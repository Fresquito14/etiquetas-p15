// Interfaz: chat con Claude, vista previa de etiquetas e impresión por Bluetooth.

import { MODELOS, MODELO_POR_DEFECTO, VERSION_APP } from "./config.js?v=12";
import { cargarTabla } from "./caducidad.js?v=12";
import { prepararFuentes, vistaEtiqueta, renderPrueba } from "./render.js?v=12";
import { cargarIconos, plantillasPropias, borrarPropia, buscarPlantilla } from "./plantillas.js?v=12";
import { configurarGaleria, abrirGaleria, abrirFormulario } from "./galeria.js?v=12";
import { configurarSelector } from "./selector_iconos.js?v=12";
import { guardarConversacion, leerConversacion, borrarConversacion, listarConversaciones } from "./historial.js?v=12";
import { aBitmap } from "./raster.js?v=12";
import { P15, hayBluetooth } from "./printer.js?v=12";

const $ = (id) => document.getElementById(id);
const chat = $("chat");
/** Icono de línea de los que trae index.html. */
function trazo(nombre) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "i");
  svg.setAttribute("aria-hidden", "true");
  const uso = document.createElementNS("http://www.w3.org/2000/svg", "use");
  uso.setAttribute("href", `#i-${nombre}`);
  svg.append(uso);
  return svg;
}
const impresora = new P15();
let conversacion = null;
let ficha = null; // {id, titulo, vista, estado}: lo que se guarda de la conversación abierta
let ocupado = false;
let foto = null; // {media_type, data, url}
let colaImpresion = Promise.resolve();
const listo = Promise.all([cargarTabla(), prepararFuentes(), cargarIconos()]);
// El módulo de Claude se precarga al abrir la app: si falla, se ve en seguida y no al enviar.
let promesaClaude = null;
function moduloClaude() {
  if (!promesaClaude) {
    promesaClaude = import("./claude.js?v=12").catch((e) => {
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
  get guardar() { return localStorage.getItem("p15.guardar") !== "0"; },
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
    borrar.className = "icono";
    borrar.append(trazo("borrar"));
    borrar.setAttribute("aria-label", `Borrar ${p.nombre}`);
    borrar.onclick = () => {
      borrarPropia(p.id);
      pintarPropias();
    };
    li.append(nombre, borrar);
    ul.append(li);
  }
}

// El aspecto cambia al tocarlo, sin esperar a Guardar. aplicarTema() está en index.html.
function pintarTema() {
  for (const b of $("tema").children) b.setAttribute("aria-pressed", b.value === (localStorage.getItem("p15.tema") || ""));
}
for (const b of $("tema").children) {
  b.onclick = () => {
    if (b.value) localStorage.setItem("p15.tema", b.value);
    else localStorage.removeItem("p15.tema");
    window.aplicarTema();
    pintarTema();
  };
}

function abrirAjustes() {
  pintarTema();
  pintarPropias();
  // La clave solo se lee; el cuadro para escribirla (y el teclado) sale al pulsar el botón.
  $("clave").value = "";
  $("clave-nueva").hidden = true;
  $("clave-guardada").hidden = false;
  $("clave-texto").textContent = ajustes.clave ? `Guardada ····${ajustes.clave.slice(-4)}` : "Sin clave todavía";
  $("btn-clave").textContent = ajustes.clave ? "Actualizar" : "Añadir";
  $("modelo").value = ajustes.modelo;
  $("autor").value = ajustes.autor;
  $("guardar").checked = ajustes.guardar;
  $("ajustes").showModal();
}

// El menú se cierra al elegir algo o al tocar fuera.
$("btn-menu").onclick = () => $("menu").showModal();
$("menu").addEventListener("click", () => $("menu").close(), true);
$("btn-ajustes").onclick = abrirAjustes;
$("btn-clave").onclick = () => {
  $("clave-guardada").hidden = true;
  $("clave-nueva").hidden = false;
  $("clave").focus();
};
$("ajustes").addEventListener("close", () => {
  if ($("ajustes").returnValue !== "ok") return;
  const antes = [ajustes.clave, ajustes.autor].join("|");
  localStorage.setItem("p15.guardar", $("guardar").checked ? "1" : "0");
  if ($("clave").value.trim()) localStorage.setItem("p15.clave", $("clave").value.trim());
  localStorage.setItem("p15.modelo", $("modelo").value);
  localStorage.setItem("p15.autor", $("autor").value.trim());
  if (conversacion && antes !== [ajustes.clave, ajustes.autor].join("|")) {
    ficha.estado = conversacion.estado(); // se vuelve a crear, con la clave nueva, donde estaba
    conversacion = null;
  }
});

// --------------------------------------------------------------------------- conversaciones

function vaciarChat() {
  conversacion = null;
  ficha = null;
  chat.querySelectorAll(".msg, .lote").forEach((n) => n.remove());
  ocultarAviso();
}

function siLibre(accion) {
  if (ocupado) aviso("Espera a que Claude termine de responder.");
  else accion();
}

$("btn-nueva").onclick = () => siLibre(() => {
  vaciarChat();
  pintarRecientes();
});

function anotar(elemento) {
  ficha?.vista.push(elemento);
}

async function guardarFicha() {
  if (!ficha || !ajustes.guardar) return;
  if (conversacion) ficha.estado = conversacion.estado();
  ficha.actualizada = Date.now();
  try {
    await guardarConversacion(ficha);
  } catch (e) {
    aviso(`No se pudo guardar la conversación: ${e?.message || e}`, "mal");
  }
}

async function abrirConversacion(id) {
  const guardada = await leerConversacion(id);
  if (!guardada) {
    aviso("Esa conversación ya no está guardada.", "mal");
    return;
  }
  vaciarChat();
  ficha = guardada;
  $("recientes").replaceChildren();
  for (const v of ficha.vista) {
    if (v.tipo === "usuario") burbujaUsuario(v.texto, v.imagen);
    else if (v.tipo === "claude") pintarTexto(burbuja("claude"), v.texto);
    else if (v.tipo === "error") burbuja("error", v.texto);
    else if (v.tipo === "lote") pintarLote(v.items);
    else if (v.tipo === "plantilla") pintarPlantilla(v.nombre, v.bits, v.svg);
  }
  bajar();
}

const cuando = (ms) => new Date(ms).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function botonConversacion(c, prefijo = "") {
  const b = document.createElement("button");
  b.type = "button";
  const t = document.createElement("span");
  t.textContent = prefijo + c.titulo;
  const f = document.createElement("small");
  f.textContent = cuando(c.actualizada);
  b.append(t, f);
  b.onclick = () => siLibre(() => {
    $("historial").close();
    abrirConversacion(c.id).catch((e) => aviso(e.message, "mal"));
  });
  return b;
}

/** En la pantalla de inicio: seguir con la última conversación. */
async function pintarRecientes() {
  $("recientes").replaceChildren();
  const [ultima] = await listarConversaciones(1).catch(() => []);
  if (ultima && !ficha) $("recientes").replaceChildren(botonConversacion(ultima, "Continuar: "));
}

async function pintarHistorial() {
  const lista = await listarConversaciones();
  $("hist-vacio").hidden = lista.length > 0;
  $("hist-lista").replaceChildren(...lista.map((c) => {
    const li = document.createElement("li");
    const abrir = botonConversacion(c);
    abrir.className = "abrir";
    const borrar = document.createElement("button");
    borrar.type = "button";
    borrar.className = "icono";
    borrar.append(trazo("borrar"));
    borrar.setAttribute("aria-label", `Borrar ${c.titulo}`);
    borrar.onclick = () => {
      // Dos toques para borrar: el primero solo pide confirmación.
      if (!borrar.dataset.seguro) {
        borrar.dataset.seguro = "1";
        borrar.textContent = "¿Borrar?";
        return;
      }
      siLibre(async () => {
        await borrarConversacion(c.id);
        if (ficha?.id === c.id) vaciarChat();
        pintarHistorial();
        pintarRecientes();
      });
    };
    li.append(abrir, borrar);
    return li;
  }));
}
$("btn-historial").onclick = async () => {
  try {
    await pintarHistorial();
    $("historial").showModal();
  } catch (e) {
    aviso(`No se pudieron leer las conversaciones: ${e?.message || e}`, "mal");
  }
};
$("hist-cerrar").onclick = () => $("historial").close();

// --------------------------------------------------------------------------- plantillas sin Claude

const ATAJOS = { zapatos: "Zapatos", congelado: "Congelado", regalo: "Regalo", tupper: "Tupper", tarro: "Tarro", percha: "Ropa" };
{
  const boton = (dibujo, texto, accion) => {
    const b = document.createElement("button");
    b.type = "button";
    b.append(trazo(dibujo), texto);
    b.onclick = () => listo.then(accion).catch((e) => aviso(e.message, "mal"));
    $("atajos").append(b);
  };
  boton("texto", "Texto", () => abrirFormulario(buscarPlantilla("texto")));
  for (const [id, nombre] of Object.entries(ATAJOS)) boton(id, nombre, () => abrirFormulario(buscarPlantilla(id)));
  boton("formatos", "Todos", abrirGaleria);
  $("btn-formatos").onclick = () => listo.then(abrirGaleria).catch((e) => aviso(e.message, "mal"));
}
configurarGaleria({
  autor: () => ajustes.autor,
  imprimir: async (trabajos) => {
    await asegurarImpresora(); // primero, mientras dura el "toque"
    await imprimir(trabajos);
  },
});
configurarSelector({
  traductor: async (texto) => {
    if (!ajustes.clave) return texto;
    const clave = `p15.trad.${texto.toLowerCase()}`;
    const sabida = localStorage.getItem(clave);
    if (sabida) return sabida;
    try {
      const ingles = await (await moduloClaude()).traducirBusqueda(ajustes.clave, texto);
      localStorage.setItem(clave, ingles);
      return ingles;
    } catch {
      return texto; // sin traducir también se puede buscar
    }
  },
});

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
    impresora.dispositivo ? "P15 desconectada" : "P15 sin conectar";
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
      aviso(`Impresas ${hechas} de ${total} ✓${impresora.aviso ? ` (ojo: ${impresora.aviso})` : ""}`, "ok");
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
    boton.textContent = "Impresa ✓";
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

function burbujaUsuario(texto, urlFoto) {
  const yo = burbuja("usuario", texto);
  if (urlFoto) {
    const img = document.createElement("img");
    img.src = urlFoto;
    yo.prepend(img);
  }
}

/** items: [{bits, copias, titulo, pie}]; las copias se cambian sobre el mismo objeto que se guarda. */
function pintarLote(items) {
  const lote = document.createElement("div");
  lote.className = "lote";
  for (const it of items) {
    const t = document.createElement("div");
    t.className = "tarjeta";
    t.append(vistaEtiqueta(it));
    const pie = document.createElement("div");
    pie.className = "pie";
    const titulo = document.createElement("span");
    titulo.className = "titulo";
    titulo.textContent = it.pie;
    titulo.hidden = it.pie === it.titulo; // ya se lee en la etiqueta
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

function pintarPlantilla(nombre, bits, svg) {
  const t = document.createElement("div");
  t.className = "tarjeta plantilla";
  const cab = document.createElement("div");
  cab.className = "titulo";
  cab.textContent = `Plantilla guardada: ${nombre} (ejemplo)`;
  t.append(cab, vistaEtiqueta({ bits, svg }));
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
    aviso("Primero pon tu clave de la API de Claude en Ajustes.", "mal");
    abrirAjustes();
    return;
  }

  // Lo primero, que se vea que se ha enviado.
  ocupado = true;
  $("btn-enviar").disabled = true;
  ocultarAviso();
  $("recientes").replaceChildren();
  ficha ||= { id: crypto.randomUUID(), titulo: (texto || "Foto").slice(0, 60), vista: [], estado: null };
  burbujaUsuario(texto, foto?.url);
  anotar({ tipo: "usuario", texto, imagen: foto?.url });
  const imagen = foto && { media_type: foto.media_type, data: foto.data };
  $("texto").value = "";
  autoAltura();
  quitarFoto();

  let respuesta = burbuja("claude escribiendo");
  let acumulado = "";
  let anotado = "";
  const anotarTexto = () => {
    const t = acumulado.trim();
    const nuevo = t.startsWith(anotado) ? t.slice(anotado.length).trim() : t;
    if (nuevo) anotar({ tipo: "claude", texto: nuevo });
    anotado = t;
  };
  let modulo = null;
  try {
    await listo;
    modulo = await moduloClaude();
    if (!conversacion) {
      conversacion = new modulo.Conversacion({ apiKey: ajustes.clave, modelo: ajustes.modelo, autor: ajustes.autor, estado: ficha.estado });
    }
    await conversacion.enviar({ texto, imagen }, {
      alTexto: (delta) => {
        acumulado += delta;
        pintarTexto(respuesta, acumulado.trimStart());
        bajar();
      },
      alEtiquetas: (lista) => {
        const fecha = (d) => d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "numeric" });
        const items = lista.map((l) => ({ bits: l.bits, svg: l.svg, copias: l.copias, titulo: l.titulo,
          pie: l.valores ? `${l.titulo} · cad. ${fecha(l.valores.caducidad)}` : l.titulo }));
        anotarTexto();
        anotar({ tipo: "lote", items });
        pintarLote(items);
      },
      alPlantilla: ({ plantilla, bits, dibujo }) => {
        anotarTexto();
        anotar({ tipo: "plantilla", nombre: plantilla.nombre, bits, svg: dibujo });
        pintarPlantilla(plantilla.nombre, bits, dibujo);
      },
      alNuevoBloque: () => {
        anotarTexto();
        respuesta.classList.remove("escribiendo");
        if (!acumulado.trim()) respuesta.remove();
        acumulado = "";
        anotado = "";
        respuesta = burbuja("claude escribiendo");
      },
    });
    if (!acumulado.trim()) respuesta.remove();
  } catch (e) {
    console.error(e);
    if (!acumulado.trim()) respuesta.remove();
    const mensaje = modulo ? modulo.mensajeDeError(e) : `No se pudo cargar la app: ${e?.message || e}. Cierra y vuelve a abrirla.`;
    burbuja("error", mensaje);
    anotarTexto();
    anotar({ tipo: "error", texto: mensaje });
  } finally {
    respuesta.classList.remove("escribiendo");
    ocupado = false;
    $("btn-enviar").disabled = false;
    bajar();
    anotarTexto();
    guardarFicha();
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

// --------------------------------------------------------------------------- teclado

// La app ocupa justo lo que se ve por encima del teclado. En Android la página ya encoge sola y no cambia nada.
const visible = window.visualViewport;
function seguirPantalla() {
  if (!visible || visible.scale > 1.01) return; // ampliada con los dedos: no tocar
  if (window.scrollY) window.scrollTo(0, 0);
  const raiz = document.documentElement.style;
  raiz.setProperty("--alto", `${visible.height}px`);
  raiz.setProperty("--arriba", `${visible.offsetTop}px`);
}
visible?.addEventListener("resize", seguirPantalla);
visible?.addEventListener("scroll", seguirPantalla);
seguirPantalla();

// --------------------------------------------------------------------------- arranque

// Ningún fallo debe quedar en silencio.
window.addEventListener("error", (ev) => aviso(`Error: ${ev.message}`, "mal"));
window.addEventListener("unhandledrejection", (ev) => aviso(`Error: ${ev.reason?.message || ev.reason}`, "mal"));

// Si hay una versión publicada más nueva que la abierta, se carga sola, salvo que se esté haciendo algo.
const miVersion = +new URL(import.meta.url).searchParams.get("v");
async function buscarVersionNueva() {
  try {
    const pagina = await (await fetch(`./?t=${Date.now()}`, { cache: "no-store" })).text();
    const nueva = +pagina.match(/app\.js\?v=(\d+)/)?.[1];
    if (!(nueva > miVersion) || new URLSearchParams(location.search).get("v") === String(nueva)) return;
    const enUso = ficha || ocupado || foto || impresora.conectada || $("texto").value || document.querySelector("dialog[open]");
    if (!enUso) location.replace(`./?v=${nueva}`); // con otra dirección el navegador no usa la página guardada
  } catch { /* sin conexión: se sigue con la que hay */ }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) buscarVersionNueva();
});
buscarVersionNueva();

$("version").textContent = `Versión ${VERSION_APP}`;
pintarImpresora("desconectada");
pintarRecientes();
navigator.storage?.persist?.().catch(() => {}); // que el móvil no borre lo guardado si falta sitio
listo.then(moduloClaude).catch((e) => aviso(`Error cargando la app: ${e?.message || e}`, "mal"));
if (!ajustes.clave) setTimeout(abrirAjustes, 300);
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
