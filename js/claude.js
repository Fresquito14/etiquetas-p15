// Conversación con Claude: el modelo propone etiquetas con la herramienta "proponer_etiquetas",
// la app las dibuja y le devuelve cómo quedan en 1 bit para que pueda corregirlas.

import Anthropic from "https://esm.sh/@anthropic-ai/sdk@1.21.0";
import { tabla, hoyISO, deISO } from "./caducidad.js";
import { NOMBRES_ICONOS } from "./iconos.js";
import { NOMBRES_PLANTILLAS, renderAlimento, renderLibre, bitsAPngBase64 } from "./render.js";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const HERRAMIENTA = {
  name: "proponer_etiquetas",
  description:
    "Propone un lote de etiquetas. La app las dibuja y se las enseña al usuario, que decide si " +
    "imprimirlas con un botón. Envía siempre el lote completo (también al corregir).",
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    properties: {
      etiquetas: {
        type: "array",
        minItems: 1,
        maxItems: 30,
        items: {
          type: "object",
          properties: {
            tipo: { type: "string", enum: ["alimento", "libre"] },
            producto: { type: "string", description: "alimento: nombre corto del producto" },
            categoria: { type: "string", description: "alimento: clave de la tabla de vida útil" },
            elaboracion: { type: "string", description: "alimento: YYYY-MM-DD (por defecto hoy)" },
            caducidad: { type: "string", description: "alimento: YYYY-MM-DD, solo para forzarla" },
            dias: { type: "integer", description: "alimento: días de vida útil, solo para forzarlos" },
            plantilla: { type: "string", enum: NOMBRES_PLANTILLAS },
            icono: { type: "string", enum: ["", ...NOMBRES_ICONOS] },
            notas: { type: "string", description: "alimento: texto corto opcional (alérgenos, lote…)" },
            titulo: { type: "string", description: "libre: descripción corta del diseño" },
            svg: { type: "string", description: "libre: documento SVG completo de 264x96" },
            copias: { type: "integer", minimum: 1, maximum: 20 },
          },
          required: ["tipo", "copias"],
        },
      },
    },
    required: ["etiquetas"],
  },
};

function promptSistema() {
  const t = tabla();
  const filas = Object.entries(t.categorias).map(([k, v]) =>
    `- ${k}: ${v.dias} días${v.icono ? `, icono ${v.icono}` : ""}${v.plantilla ? `, plantilla ${v.plantilla}` : ""}` +
    ` (${(v.alias || []).join(", ")})`).join("\n");
  return `Eres el asistente de etiquetas de una cocina. Diseñas etiquetas para una impresora térmica \
Pristar P15: etiquetas de 33 x 12 mm, que son 264 x 96 puntos en blanco y negro puro. \
Responde en español y breve: en cocina hay prisa.

## Cómo trabajar
- Cuando pidan etiquetas (por texto, dictado o foto de un ticket o albarán), llama a proponer_etiquetas \
con todas. La app las dibuja y las enseña; el usuario las imprime con un botón. Tú no imprimes: nunca \
digas que algo se ha impreso.
- Después de proponer, resume en una o dos frases qué etiquetas son y las caducidades. Pregunta solo si \
algo es ambiguo de verdad (por ejemplo, si no sabes si es crudo o cocinado y eso cambia la caducidad).
- Si piden cambios, vuelve a llamar a proponer_etiquetas con el lote completo corregido.
- En el turno siguiente a cada propuesta recibes el resultado de la herramienta con la imagen en 1 bit \
de cada etiqueta, exactamente como saldrá impresa. Revísala: si algo se lee mal, se corta o se empasta, \
corrígelo en la siguiente propuesta y dilo.
- Si te piden algo que no son etiquetas, contesta brevemente y vuelve al tema.

## Etiquetas de alimentos (tipo "alimento")
- producto: nombre corto y claro, como lo diría el cocinero ("Salsa brava", "Pechuga de pollo"), \
de unos 25 caracteres como mucho; abrevia si hace falta. Sin marcas salvo que importen.
- categoria: una clave de la tabla. La app calcula caducidad = elaboración + días de la categoría. \
Pon "caducidad" o "dias" solo si el usuario lo dice o el producto lo exige claramente.
- elaboracion: hoy, salvo que digan otra fecha.
- plantilla: "icono" (dibujo a la izquierda, la preferida para carne, ave y pescado), "dia" (bloque \
negro con el día de la semana de caducidad, la de por defecto), "clasica", "congelado" (copo de nieve y \
fechas con año) o "simple". Normalmente no la pongas: la categoría ya elige bien.
- icono: ${NOMBRES_ICONOS.join(", ")}. Solo tiene sentido con carne, ave o pescado (esas categorías ya \
lo ponen solas).
- notas: opcional y corto (alérgenos, lote…). copias: cuántas iguales.

Tabla de vida útil (días desde la elaboración o apertura; orientativa, la decide la cocina según su \
APPCC). Si no encaja ninguna se usa "${t.por_defecto}":
${filas}

## Fotos de tickets o albaranes
Extrae solo lo que tenga sentido etiquetar (alimentos frescos, que se abren, se elaboran o se \
congelan) e ignora bolsas, limpieza, descuentos y totales. Normaliza los nombres \
("PECH.POLLO FIL 1KG" pasa a "Pechuga de pollo"). Pon una etiqueta por producto. Si la foto no se lee \
bien, dilo y propone solo lo que estés seguro.

## Diseños libres (tipo "libre")
Úsalos cuando pidan algo especial o decorativo (el nombre de un niño, una fiesta, un dibujo) o algo que \
las plantillas no cubren. En "svg" va un documento SVG completo:
- Raíz: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 96">. El fondo ya es blanco.
- Solo negro (#000) y blanco (#fff). Nada de grises, degradados, opacidad, filtros, sombras, imágenes \
ni foreignObject: la impresora es de 1 bit y todo se umbraliza al 50 %.
- Fuentes disponibles, con este font-family exacto: 'Barlow Condensed' (weight 600 o 700, la de las \
plantillas), 'Barlow Semi Condensed' (600/700), 'Anton' (muy gruesa, tipo Impact), 'Pacifico' \
(manuscrita), 'Lobster' (rotulación retro) y 'Mountains of Christmas' (navideña, weight 700). No hay \
más fuentes, y los emojis no se ven.
- Legibilidad a 8 puntos/mm: el texto principal, de 28 px de alto o más; ningún texto de menos de 12 px; \
trazos de 2 px o más; huecos blancos de 2 px o más; margen de 2 px a los bordes.
- Dibujos: siluetas macizas y sencillas (path, polygon, circle) que se reconozcan con 12 mm de alto; \
detalles interiores en blanco sobre negro.
- Texto encima de un dibujo: con halo blanco (stroke="#fff" stroke-width="3" paint-order="stroke").
- Con efectos cargados (llamas, nieve, estrellas), MAYÚSCULAS y letras separadas (letter-spacing) para \
que no se cierren los huecos de la O o la A.
- Aprovecha toda la etiqueta: el elemento principal, grande.
Diseños que ya gustaron: un coche enorme de perfil ocupando toda la etiqueta con un nombre pequeñito en \
una esquina; un nombre con letras navideñas, guirnalda de luces y copos de nieve; un nombre en MAYÚSCULAS \
con las letras en llamas.`;
}

function fechaHoy() {
  const d = deISO(hoyISO());
  return `Hoy es ${DIAS[d.getDay()]}, ${hoyISO()}.`;
}

// --------------------------------------------------------------------------- herramienta

const esFecha = (s) => s === undefined || s === "" || !!deISO(s);

/** Valida y dibuja el lote. Lanza Error con un mensaje para que Claude lo corrija. */
async function procesar(input, autor) {
  const lista = input?.etiquetas;
  if (!Array.isArray(lista) || !lista.length) throw new Error("Falta la lista 'etiquetas'.");
  const errores = [];
  const res = [];
  for (const [i, e] of lista.entries()) {
    const n = `Etiqueta ${i + 1}`;
    try {
      const copias = Math.max(1, Math.min(20, parseInt(e.copias || 1, 10) || 1));
      if (e.tipo === "libre") {
        if (typeof e.svg !== "string" || !e.svg.includes("<svg")) throw new Error("falta 'svg'.");
        const { bits } = await renderLibre(e.svg);
        res.push({ spec: { ...e, copias }, bits, titulo: e.titulo || "Diseño libre" });
      } else if (e.tipo === "alimento") {
        if (typeof e.producto !== "string" || !e.producto.trim()) throw new Error("falta 'producto'.");
        if (!esFecha(e.elaboracion) || !esFecha(e.caducidad)) throw new Error("fecha no válida (usa YYYY-MM-DD).");
        if (e.plantilla && !NOMBRES_PLANTILLAS.includes(e.plantilla)) throw new Error(`plantilla '${e.plantilla}' no existe.`);
        const { bits, etiqueta } = renderAlimento({ ...e, copias }, autor);
        res.push({ spec: { ...e, copias }, bits, titulo: e.producto, etiqueta });
      } else {
        throw new Error("'tipo' debe ser 'alimento' o 'libre'.");
      }
    } catch (err) {
      errores.push(`${n}: ${err.message}`);
    }
  }
  if (errores.length) throw new Error(`No se pudo dibujar el lote. ${errores.join(" ")} Corrígelo y vuelve a proponer el lote completo.`);
  return res;
}

function resultadoHerramienta(id, lista) {
  const contenido = [{
    type: "text",
    text: `Dibujadas ${lista.length} etiquetas. Debajo, cada una en 1 bit tal como se imprimirá (ampliada x2). ` +
      "El usuario las está viendo y decidirá si imprimirlas.",
  }];
  for (const [i, l] of lista.entries()) {
    const e = l.etiqueta;
    const extra = e ? ` · categoría ${e.categoria} · caduca ${e.caducidad.toLocaleDateString("es-ES")}` : "";
    contenido.push({ type: "text", text: `${i + 1}. ${l.titulo}${extra} · x${l.spec.copias}` });
    contenido.push({ type: "image", source: { type: "base64", media_type: "image/png", data: bitsAPngBase64(l.bits, 2) } });
  }
  return { type: "tool_result", tool_use_id: id, content: contenido };
}

// --------------------------------------------------------------------------- conversación

export function mensajeDeError(e) {
  if (e instanceof Anthropic.AuthenticationError) return "La clave de API no es válida. Revísala en ⚙ Ajustes.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Esta clave no tiene permiso para usar el modelo elegido.";
  if (e instanceof Anthropic.RateLimitError) return "Demasiadas peticiones seguidas. Espera un momento y repite.";
  if (e instanceof Anthropic.APIConnectionError) return "No hay conexión con Claude. ¿Tienes internet?";
  if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) {
    return "La cuenta de la API no tiene saldo. Añade crédito en console.anthropic.com → Billing.";
  }
  if (e instanceof Anthropic.APIError) return `Error de la API (${e.status ?? "?"}): ${e.message}`;
  return String(e?.message || e);
}

export class Conversacion {
  constructor({ apiKey, modelo, autor }) {
    this.cliente = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
    this.modelo = modelo;
    this.autor = autor || "";
    this.mensajes = [];
    this.pendientes = []; // resultados de herramienta que viajan con el próximo mensaje del usuario
  }

  /**
   * Envía un turno del usuario. `imagen` = {media_type, data} en base64.
   * Callbacks: alTexto(delta) mientras escribe, alEtiquetas(lista) al proponer, alNuevoBloque() entre vueltas.
   */
  async enviar({ texto, imagen }, { alTexto, alEtiquetas, alNuevoBloque } = {}) {
    const contenido = [...this.pendientes];
    if (imagen) contenido.push({ type: "image", source: { type: "base64", ...imagen } });
    contenido.push({ type: "text", text: texto?.trim() || "Haz las etiquetas de lo que hay en esta foto." });
    const copiaMensajes = this.mensajes.length;
    const copiaPendientes = this.pendientes;
    this.pendientes = [];
    this.mensajes.push({ role: "user", content: contenido });

    try {
      for (let vuelta = 0; vuelta < 3; vuelta++) {
        if (vuelta) alNuevoBloque?.();
        const flujo = this.cliente.messages.stream({
          model: this.modelo,
          max_tokens: 16000,
          system: [{ type: "text", text: promptSistema() }, { type: "text", text: fechaHoy() }],
          tools: [HERRAMIENTA],
          messages: this.mensajes,
          output_config: { effort: "medium" },
          cache_control: { type: "ephemeral" },
        });
        flujo.on("text", (delta) => alTexto?.(delta));
        const msg = await flujo.finalMessage();

        if (msg.stop_reason === "refusal") {
          this.mensajes.length = copiaMensajes;
          this.pendientes = copiaPendientes;
          alTexto?.("\n(Claude no puede ayudar con esta petición.)");
          return;
        }
        this.mensajes.push({ role: "assistant", content: msg.content });

        const usos = msg.content.filter((b) => b.type === "tool_use");
        if (!usos.length) return;

        const resultados = [];
        let conErrores = false;
        for (const uso of usos) {
          try {
            if (msg.stop_reason === "max_tokens") {
              throw new Error("La respuesta se cortó por larga. Simplifica los SVG o propone menos etiquetas.");
            }
            const lista = await procesar(uso.input, this.autor);
            alEtiquetas?.(lista);
            resultados.push(resultadoHerramienta(uso.id, lista));
          } catch (err) {
            conErrores = true;
            resultados.push({ type: "tool_result", tool_use_id: uso.id, is_error: true, content: err.message });
          }
        }
        if (!conErrores) {
          this.pendientes = resultados; // Claude verá las imágenes en el próximo turno del usuario
          return;
        }
        this.mensajes.push({ role: "user", content: resultados }); // que lo corrija ya
      }
      alTexto?.("\n(No consiguió un lote válido; prueba a pedirlo de otra forma.)");
    } catch (e) {
      this.mensajes.length = copiaMensajes;
      this.pendientes = copiaPendientes;
      throw e;
    }
  }
}
