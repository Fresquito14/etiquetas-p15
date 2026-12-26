// Driver Web Bluetooth de la Pristar/Marklife P15 (protocolo "L11").
// Port de etiquetas/printer.py, basado en tomLadder/thermoprint y eigger/hass-marklife (MIT).
//
// Un único flujo por etiqueta (validado en la P15R):
//   despertar 15x00 -> activar 10 FF F1 02 -> raster 1D 76 30 00 wl wh hl hh + datos
//   -> ir al hueco 1D 0C -> fin 10 FF F1 45
// Paquetes de 180 bytes cada 10 ms, gastando los créditos que concede la característica CX.

import { IMPRESORA } from "./config.js?v=12";

const uuid = (corto) => `0000${corto}-0000-1000-8000-00805f9b34fb`;
const SERVICIO = uuid("ff00");
const RX = uuid("ff01"); // notificaciones impresora -> móvil
const TX = uuid("ff02"); // escritura sin respuesta móvil -> impresora
const CX = uuid("ff03"); // créditos y MTU

const ESTADOS = { 1: "sin papel", 2: "tapa abierta", 3: "sobrecalentada", 4: "batería baja", 5: "tapa cerrada" };
const FALLOS = new Set(["sin papel", "tapa abierta", "sobrecalentada"]);

const DESPERTAR = new Uint8Array(15);
const ACTIVAR = Uint8Array.of(0x10, 0xff, 0xf1, 0x02);
const IR_AL_HUECO = Uint8Array.of(0x1d, 0x0c);
const FIN = Uint8Array.of(0x10, 0xff, 0xf1, 0x45);

const TIEMPO_RESULTADO = 30000;
const INANICION = 3000;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export class ErrorImpresora extends Error {}

function unir(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const res = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    res.set(p, pos);
    pos += p.length;
  }
  return res;
}

/** Trabajo completo de una etiqueta a partir del bitmap de raster.js. */
export function trabajo({ datos, bytesPorFila, alto }) {
  const cabecera = Uint8Array.of(0x1d, 0x76, 0x30, 0x00,
    bytesPorFila & 0xff, bytesPorFila >> 8, alto & 0xff, alto >> 8);
  return unir(DESPERTAR, ACTIVAR, cabecera, datos, IR_AL_HUECO, FIN);
}

export function hayBluetooth() {
  return typeof navigator !== "undefined" && !!navigator.bluetooth;
}

export class P15 {
  constructor() {
    this.dispositivo = null;
    this.tx = null;
    this.creditos = 0;
    this.ultimoCredito = Date.now();
    this.paquete = IMPRESORA.paquete;
    this.fallo = null;
    this.aviso = null;
    this._exito = null;
    this.alCambiar = () => {}; // (conectada: boolean, nombre: string) => void
    this._oirRx = (ev) => this._alRecibirRx(ev.target.value);
    this._oirCx = (ev) => this._alRecibirCx(ev.target.value);
  }

  get conectada() {
    return !!this.dispositivo?.gatt?.connected && !!this.tx;
  }

  get nombre() {
    return this.dispositivo?.name || "";
  }

  /** Abre el selector de Bluetooth (necesita un toque del usuario) y conecta. */
  async elegir() {
    if (!hayBluetooth()) {
      throw new ErrorImpresora("Este navegador no tiene Web Bluetooth. Usa Chrome en Android.");
    }
    this.dispositivo = await navigator.bluetooth.requestDevice({
      filters: IMPRESORA.prefijos.map((p) => ({ namePrefix: p })),
      optionalServices: [SERVICIO],
    });
    this.dispositivo.addEventListener("gattserverdisconnected", () => {
      this.tx = null;
      this.alCambiar(false, this.nombre);
    });
    await this.conectar();
  }

  /** Conecta (o reconecta) con la impresora ya elegida. */
  async conectar() {
    if (!this.dispositivo) return this.elegir();
    if (this.conectada) return;
    let ultimoError;
    for (let intento = 0; intento < 3; intento++) {
      try {
        const servidor = await this.dispositivo.gatt.connect();
        const servicio = await servidor.getPrimaryService(SERVICIO);
        const rx = await servicio.getCharacteristic(RX);
        const cx = await servicio.getCharacteristic(CX);
        this.tx = await servicio.getCharacteristic(TX);
        this.creditos = 0;
        this.paquete = IMPRESORA.paquete;
        // Al reconectar Chrome puede devolver los mismos objetos: evitamos oyentes duplicados.
        rx.removeEventListener("characteristicvaluechanged", this._oirRx);
        cx.removeEventListener("characteristicvaluechanged", this._oirCx);
        rx.addEventListener("characteristicvaluechanged", this._oirRx);
        cx.addEventListener("characteristicvaluechanged", this._oirCx);
        await rx.startNotifications();
        await cx.startNotifications();
        const fin = Date.now() + 3000;
        while (this.creditos <= 0 && Date.now() < fin) await dormir(50);
        this.alCambiar(true, this.nombre);
        return;
      } catch (e) {
        ultimoError = e;
        await dormir(600);
      }
    }
    throw new ErrorImpresora(`No pude conectar con ${this.nombre || "la impresora"}: ${ultimoError?.message}. ` +
      "¿Está encendida y con la app Marklife cerrada?");
  }

  desconectar() {
    if (this.dispositivo?.gatt?.connected) this.dispositivo.gatt.disconnect();
  }

  _alRecibirRx(vista) {
    const d = new Uint8Array(vista.buffer, vista.byteOffset, vista.byteLength);
    if (!d.length) return;
    if ([0xaa, 0x4f, 0x4b].includes(d[0])) {
      this._exito?.();
    } else if (d[0] === 0xff && d.length >= 2) {
      const estado = ESTADOS[d[1]] || `estado ${d[1].toString(16)}`;
      if (FALLOS.has(estado)) {
        this.fallo = estado;
        this._exito?.();
      } else if (estado === "batería baja") {
        this.aviso = estado;
      }
    }
  }

  _alRecibirCx(vista) {
    const d = new Uint8Array(vista.buffer, vista.byteOffset, vista.byteLength);
    if (d.length >= 2 && d[0] === 0x01) {
      this.creditos += d[1];
      this.ultimoCredito = Date.now();
    } else if (d.length >= 3 && d[0] === 0x02) {
      const mtu = d[1] | (d[2] << 8);
      if (mtu > 3) this.paquete = Math.min(this.paquete, mtu - 3);
    } else if (d.length && [0xaa, 0x4f, 0x4b].includes(d[0])) {
      this._exito?.();
    }
  }

  async _escribir(trozo) {
    if (this.tx.writeValueWithoutResponse) await this.tx.writeValueWithoutResponse(trozo);
    else await this.tx.writeValue(trozo);
  }

  async _enviar(datos, alAvanzar) {
    let pos = 0;
    this.ultimoCredito = Date.now();
    while (pos < datos.length) {
      if (this.fallo) throw new ErrorImpresora(`La impresora dice: ${this.fallo}`);
      if (!this.conectada) throw new ErrorImpresora("Se perdió la conexión con la impresora.");
      if (this.creditos <= 0) {
        if (Date.now() - this.ultimoCredito >= INANICION) {
          this.creditos = 1;
          this.ultimoCredito = Date.now();
        } else {
          await dormir(IMPRESORA.tickMs);
          continue;
        }
      }
      const trozo = datos.slice(pos, pos + this.paquete);
      try {
        await this._escribir(trozo);
      } catch (e) {
        // Si el MTU negociado es pequeño, reintentamos con paquetes mínimos.
        if (this.paquete > 20) {
          this.paquete = 20;
          continue;
        }
        throw new ErrorImpresora(`Error enviando datos: ${e.message}`);
      }
      this.creditos -= 1;
      pos += trozo.length;
      alAvanzar?.(pos / datos.length);
      await dormir(IMPRESORA.tickMs);
    }
  }

  /** Imprime `copias` veces el bitmap (de raster.aBitmap). */
  async imprimir(bitmap, copias = 1, alAvanzar) {
    await this.conectar();
    const datos = trabajo(bitmap);
    for (let i = 0; i < Math.max(1, copias); i++) {
      this.fallo = null;
      const exito = new Promise((resolver) => (this._exito = resolver));
      await this._enviar(datos, (f) => alAvanzar?.((i + f) / copias));
      const resultado = await Promise.race([exito.then(() => "ok"), dormir(TIEMPO_RESULTADO).then(() => "tiempo")]);
      this._exito = null;
      if (resultado === "tiempo") {
        if (!this.conectada) return; // algunas se apagan al terminar: se da por buena
        throw new ErrorImpresora("La impresora no confirmó la etiqueta en 30 s.");
      }
      if (this.fallo) throw new ErrorImpresora(`La impresora dice: ${this.fallo}`);
    }
  }
}
