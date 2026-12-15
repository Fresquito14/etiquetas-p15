// Interfaz: chat con Claude, vista previa de etiquetas e impresión por Bluetooth.

import { MODELOS, MODELO_POR_DEFECTO, VERSION_APP } from "./config.js";
import { cargarTabla } from "./caducidad.js";
import { prepararFuentes, bitsACanvas, renderPrueba } from "./render.js";
import { cargarIconos, plantillasPropias, borrarPropia } from "./plantillas.js";
import { aBitmap } from "./raster.js";
import { P15, hayBluetooth } from "./printer.js";

const $ = (id) => document.getElementById(id);
const chat = $("chat");
const impresora = new P15();
let conversacion = null;
let ocupado = false;
let foto = null; // {media_type, data, url}
let colaImpresion = Promise.resolve();
const listo = Promise.all([cargarTabla(), prepararFuentes(), cargarIconos()]);
// El módulo de Claude se precarga al abrir la app: si falla, se ve en seguida y no al enviar.
let promesaClaude = null;
function moduloClaude() {
  if (!promesaClaude) {
    promesaClaude = import("./claude.js").catch((e) => {
      promesaClaude = null; // que el siguiente intento vuelva a probar
      throw e;
    });
  }
  return promesaClaude;
}

// --------------------------------------------------------------------------- ajustes

const ajustes = {
  get clave() { return localStorage.getItem("p15.clave") || ""; },
  get modelo() { return localStorage.getItem("p15.modelo") || MODELO_POR_DEFECTO; },
  get autor() { return localStorage.getItem("p15.autor") || ""; },
};

for (const m of MODELOS) $("modelo").append(new Option(m.nombre, m.id));

function pintarPropias() {
  const ul = $("propias");
  ul.replaceChildren();
  const lista = plantillasPropias();
  $("sin-propias").hidden = lista.length > 0;
  for (const p of lista) {
    const li = document.createElement("li");
    const nombre = document.createElement("span");
    nombre.textContent = p.nombre;
    const borrar = document.createElement("button");
    borrar.type = "button";
    borrar.textContent = "🗑";
    borrar.title = `Borrar ${p.nombre}`;
    borrar.onclick = () => {
      borrarPropia(p.id);
      conversacion = null; // el catálogo ha cambiado
      pintarPropias();
    };
    li.append(nombre, borrar);
    ul.append(li);
  }
}

function abrirAjustes() {
  pintarPropias();
  $("clave").value = ajustes.clave;
  $("modelo").value = ajustes.modelo;
  $("autor").value = ajustes.autor;
  $("ajustes").showModal();
}

$("btn-ajustes").onclick = abrirAjustes;
$("ajustes").addEventListener("close", () => {
  if ($("ajustes").returnValue !== "ok") return;
  const antes = [ajustes.clave, ajustes.modelo, ajustes.autor].join("|");
  localStorage.setItem("p15.clave", $("clave").value.trim());
  localStorage.setItem("p15.modelo", $("modelo").value);
  localStorage.setItem("p15.autor", $("autor").value.trim());
  if (antes !== [ajustes.clave, ajustes.modelo, ajustes.autor].join("|")) {
    conversacion = null; // con otro modelo o clave empezamos de cero
  }
});

$("btn-nueva").onclick = () => {
  conversacion = null;
  chat.querySelectorAll(".msg, .lote").forEach((n) => n.remove());
  ocultarAviso();
};

// --------------------------------------------------------------------------- avisos

let temporizadorAviso;
function aviso(texto, tipo = "") {
  const a = $("aviso");
  a.textContent = texto;
  a.className = tipo;
  a.hidden = false;
  clearTimeout(temporizadorAviso);
  if (tipo === "ok") temporizadorAviso = setTimeout(ocultarAviso, 4000);
}
function ocultarAviso() {
  $("aviso").hidden = true;
}

// --------------------------------------------------------------------------- impresora

function pintarImpresora(estado) {
  const chip = $("btn-impresora");
  chip.classList.toggle("conectada", estado === "conectada");
  chip.classList.toggle("ocupada", estado === "ocupada");
  $("txt-impresora").textContent =
    estado === "ocupada" ? "Imprimiendo…" :
    estado === "conectada" ? impresora.nombre.replace(/_BLE$/, "") :
    impresora.dispositivo ? "Reconectar" : "Conectar P15";
}
impresora.alCambiar = (conectada) => pintarImpresora(conectada ? "conectada" : "desconectada");

/** Debe llamarse directamente desde un toque (el selector de Bluetooth lo exige). */
async function asegurarImpresora() {
  if (!hayBluetooth()) throw new Error("Este navegador no tiene Bluetooth web. Abre la app en Chrome (Android).");
  if (!impresora.dispositivo) await impresora.elegir();
  else await impresora.conectar();
}

$("btn-impresora").onclick = async () => {
  try {
    await asegurarImpresora();
    aviso(`Conectada a ${impresora.nombre}`, "ok");
  } catch (e) {
    if (e.name !== "NotFoundError") aviso(e.message, "mal"); // NotFoundError = cerró el selector
  }
};

/** Pone en cola la impresión de [{bits, copias, titulo}] y devuelve una promesa. */
function imprimir(trabajos) {
  const tarea = colaImpresion.then(async () => {
    pintarImpresora("ocupada");
    try {
      const total = trabajos.reduce((n, t) => n + t.copias, 0);
      let hechas = 0;
      for (const t of trabajos) {
        aviso(`Imprimiendo ${t.titulo}…`);
        await impresora.imprimir(aBitmap(t.bits), t.copias);
        hechas += t.copias;
      }
      aviso(`Impresas ${hechas} de ${total} ✔${impresora.aviso ? ` (ojo: ${impresora.aviso})` : ""}`, "ok");
    } finally {
      pintarImpresora(impresora.conectada ? "conectada" : "desconectada");
    }
  });
  colaImpresion = tarea.catch(() => {});
  return tarea;
}

async function alPulsarImprimir(boton, trabajos) {
  boton.disabled = true;
  try {
    await asegurarImpresora(); // primero, mientras dura el "toque"
    await imprimir(trabajos);
    boton.classList.add("hecho");
    boton.textContent = "Impresa ✔";
  } catch (e) {
    if (e.name !== "NotFoundError") aviso(e.message, "mal");
  } finally {
    boton.disabled = false;
  }
}

$("btn-prueba").onclick = async () => {
  try {
    await asegurarImpresora();
    await listo;
    await imprimir([{ bits: (await renderPrueba()).bits, copias: 1, titulo: "la prueba" }]);
  } catch (e) {
    if (e.name !== "NotFoundError") aviso(e.message, "mal");
  }
};

// --------------------------------------------------------------------------- chat

function burbuja(clase, texto = "") {
  const div = document.createElement("div");
  div.className = `msg ${clase}`;
  div.textContent = texto;
  chat.append(div);
  bajar();
  return div;
}

function bajar() {
  chat.scrollTop = chat.scrollHeight;
}

// Markdown mínimo: **negrita** (el texto ya va escapado con textContent).
function pintarTexto(div, texto) {
  div.replaceChildren();
  texto.split(/(\*\*[^*]+\*\*)/).forEach((trozo) => {
    if (/^\*\*[^*]+\*\*$/.test(trozo)) {
      const b = document.createElement("b");
      b.textContent = trozo.slice(2, -2);
      div.append(b);
    } else if (trozo) {
      div.append(trozo);
    }
  });
}

function pintarLote(lista) {
  const lote = document.createElement("div");
  lote.className = "lote";
  const items = lista.map((l) => ({ bits: l.bits, copias: l.copias, titulo: l.titulo, valores: l.valores }));
  for (const it of items) {
    const t = document.createElement("div");
    t.className = "tarjeta";
    t.append(bitsACanvas(it.bits, 3));
    const pie = document.createElement("div");
    pie.className = "pie";
    const titulo = document.createElement("span");
    titulo.className = "titulo";
    titulo.textContent = it.valores
      ? `${it.titulo} · cad. ${it.valores.caducidad.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "numeric" })}`
      : it.titulo;
    const copias = document.createElement("div");
    copias.className = "copias";
    const menos = document.createElement("button");
    const num = document.createElement("span");
    const mas = document.createElement("button");
    menos.textContent = "−";
    mas.textContent = "+";
    num.textContent = it.copias;
    menos.onclick = () => { it.copias = Math.max(1, it.copias - 1); num.textContent = it.copias; actualizarTodas(); };
    mas.onclick = () => { it.copias = Math.min(20, it.copias + 1); num.textContent = it.copias; actualizarTodas(); };
    copias.append(menos, num, mas);
    const btn = document.createElement("button");
    btn.className = "btn-imprimir";
    btn.textContent = "Imprimir";
    btn.onclick = () => alPulsarImprimir(btn, [it]);
    pie.append(titulo, copias, btn);
    t.append(pie);
    lote.append(t);
  }
  let todas = null;
  function actualizarTodas() {
    if (todas) todas.textContent = `Imprimir todas (${items.reduce((n, i) => n + i.copias, 0)})`;
  }
  if (items.length > 1) {
    todas = document.createElement("button");
    todas.className = "btn-imprimir imprimir-todas";
    todas.onclick = () => alPulsarImprimir(todas, items);
    lote.append(todas);
    actualizarTodas();
  }
  chat.append(lote);
  bajar();
}

function pintarPlantilla(plantilla, bits) {
  const t = document.createElement("div");
  t.className = "tarjeta plantilla";
  const cab = document.createElement("div");
  cab.className = "titulo";
  cab.textContent = `Plantilla guardada: ${plantilla.nombre} (ejemplo)`;
  t.append(cab, bitsACanvas(bits, 3));
  const lote = document.createElement("div");
  lote.className = "lote";
  lote.append(t);
  chat.append(lote);
  bajar();
}

async function enviar() {
  if (ocupado) return;
  const texto = $("texto").value.trim();
  if (!texto && !foto) {
    aviso("Escribe, dicta o adjunta una foto antes de enviar.");
    $("texto").focus();
    return;
  }
  if (!ajustes.clave) {
    aviso("Primero pon tu clave de la API de Claude en ⚙ Ajustes.", "mal");
    abrirAjustes();
    return;
  }

  // Lo primero, que se vea que se ha enviado.
  ocupado = true;
  $("btn-enviar").disabled = true;
  ocultarAviso();
  const yo = burbuja("usuario", texto);
  if (foto) {
    const img = document.createElement("img");
    img.src = foto.url;
    yo.prepend(img);
  }
  const imagen = foto && { media_type: foto.media_type, data: foto.data };
  $("texto").value = "";
  autoAltura();
  quitarFoto();

  let respuesta = burbuja("claude escribiendo");
  let acumulado = "";
  let modulo = null;
  try {
    await listo;
    modulo = await moduloClaude();
    if (!conversacion) {
      conversacion = new modulo.Conversacion({ apiKey: ajustes.clave, modelo: ajustes.modelo, autor: ajustes.autor });
    }
    await conversacion.enviar({ texto, imagen }, {
      alTexto: (delta) => {
        acumulado += delta;
        pintarTexto(respuesta, acumulado.trimStart());
        bajar();
      },
      alEtiquetas: (lista) => pintarLote(lista),
      alPlantilla: ({ plantilla, bits }) => pintarPlantilla(plantilla, bits),
      alNuevoBloque: () => {
        respuesta.classList.remove("escribiendo");
        if (!acumulado.trim()) respuesta.remove();
        acumulado = "";
        respuesta = burbuja("claude escribiendo");
      },
    });
    if (!acumulado.trim()) respuesta.remove();
  } catch (e) {
    console.error(e);
    if (!acumulado.trim()) respuesta.remove();
    burbuja("error", modulo ? modulo.mensajeDeError(e) : `No se pudo cargar la app: ${e?.message || e}. Cierra y vuelve a abrirla.`);
  } finally {
    respuesta.classList.remove("escribiendo");
    ocupado = false;
    $("btn-enviar").disabled = false;
    bajar();
  }
}

$("form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  enviar();
});
$("btn-enviar").addEventListener("click", (ev) => {
  ev.preventDefault();
  enviar();
});
$("texto").addEventListener("keydown", (ev) => {
  // En el ordenador Enter envía; en el móvil el teclado ya trae su botón.
  if (ev.key === "Enter" && !ev.shiftKey && !matchMedia("(pointer: coarse)").matches) {
    ev.preventDefault();
    enviar();
  }
});
function autoAltura() {
  const t = $("texto");
  t.style.height = "auto";
  t.style.height = `${Math.min(t.scrollHeight, 140)}px`;
}
$("texto").addEventListener("input", autoAltura);

// --------------------------------------------------------------------------- foto

async function prepararFoto(archivo) {
  const bmp = await createImageBitmap(archivo);
  const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.85);
  return { media_type: "image/jpeg", data: url.split(",")[1], url };
}

$("foto").addEventListener("change", async () => {
  const archivo = $("foto").files[0];
  $("foto").value = "";
  if (!archivo) return;
  try {
    foto = await prepararFoto(archivo);
    $("adjunto-img").src = foto.url;
    $("adjunto").hidden = false;
  } catch {
    aviso("No pude leer esa imagen.", "mal");
  }
});
function quitarFoto() {
  foto = null;
  $("adjunto").hidden = true;
}
$("adjunto-quitar").onclick = quitarFoto;

// --------------------------------------------------------------------------- voz

const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!Reconocimiento) {
  $("btn-voz").hidden = true; // queda el micrófono del teclado
} else {
  let rec = null;
  $("btn-voz").onclick = () => {
    if (rec) {
      rec.stop();
      return;
    }
    rec = new Reconocimiento();
    rec.lang = "es-ES";
    rec.interimResults = true;
    rec.continuous = false;
    const base = $("texto").value.trim();
    rec.onresult = (ev) => {
      const dicho = Array.from(ev.results).map((r) => r[0].transcript).join(" ");
      $("texto").value = [base, dicho].filter(Boolean).join(" ");
      autoAltura();
    };
    rec.onerror = (ev) => {
      if (ev.error !== "no-speech" && ev.error !== "aborted") aviso(`Micrófono: ${ev.error}`, "mal");
    };
    rec.onend = () => {
      rec = null;
      $("btn-voz").classList.remove("escuchando");
    };
    rec.start();
    $("btn-voz").classList.add("escuchando");
  };
}

// --------------------------------------------------------------------------- arranque

// Ningún fallo debe quedar en silencio.
window.addEventListener("error", (ev) => aviso(`Error: ${ev.message}`, "mal"));
window.addEventListener("unhandledrejection", (ev) => aviso(`Error: ${ev.reason?.message || ev.reason}`, "mal"));

$("version").textContent = `Versión ${VERSION_APP}`;
pintarImpresora("desconectada");
listo.then(moduloClaude).catch((e) => aviso(`Error cargando la app: ${e?.message || e}`, "mal"));
if (!ajustes.clave) setTimeout(abrirAjustes, 300);
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
