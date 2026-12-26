// Ventana para elegir icono: los de la app, los propios, internet o una imagen del móvil.

import { iconos, guardarIcono, borrarIcono } from "./plantillas.js?v=11";
import { vistaEtiqueta } from "./render.js?v=11";
import { buscarEnRed, abrirImagen, imagenAIcono, muestraIcono, urlIcono, COLECCIONES } from "./iconos_red.js?v=11";

const $ = (id) => document.getElementById(id);
const GRUPOS = { propios: "Míos", comida: "Comida", calzado: "Calzado", ropa: "Ropa", fiestas: "Regalos y fiestas",
  temporada: "Temporada", casa: "Casa", animales: "Animales", personas: "Personas", avisos: "Avisos" };
const sinTildes = (t) => t.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

let alTerminar = null;
let traducir = async (t) => t;
let primero = [];
let candidato = null; // icono de fuera pendiente de guardar
let imagen = null;
let turno = 0;

/** `traductor` pasa la búsqueda al inglés, que es el idioma del buscador. */
export function configurarSelector({ traductor }) {
  traducir = traductor;
}

function boton(ic, titulo, alTocar) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ic";
  b.title = titulo;
  const img = document.createElement("img");
  img.src = urlIcono(ic);
  img.alt = "";
  const t = document.createElement("span");
  t.textContent = titulo;
  b.append(img, t);
  b.onclick = alTocar;
  return b;
}

function seccion(titulo, botones) {
  const h = document.createElement("h3");
  h.textContent = titulo;
  const r = document.createElement("div");
  r.className = "rejilla";
  r.append(...botones);
  $("ic-lista").append(h, r);
}

function nota(texto) {
  const p = document.createElement("p");
  p.className = "nota";
  p.textContent = texto;
  $("ic-lista").append(p);
}

function pintarLocales() {
  turno++;
  $("ic-lista").replaceChildren();
  const q = sinTildes($("ic-buscar").value.trim()).replace(/\s+/g, "_");
  const orden = [...new Set(["propios", ...primero, ...Object.keys(GRUPOS)])];
  let hay = 0;
  for (const g of orden) {
    const lista = Object.entries(iconos()).filter(([n, ic]) => ic.grupo === g &&
      (!q || n.includes(q) || ic.alias?.some((a) => a.includes(q))));
    if (!lista.length) continue;
    hay += lista.length;
    seccion(GRUPOS[g] || g, lista.map(([n, ic]) => boton(ic, ic.nombre || n.replaceAll("_", " "),
      () => (g === "propios" ? revisar({ ...ic }, n) : terminar(n)))));
  }
  if (!hay) nota("La app no trae ninguno así. Prueba a buscarlo en internet.");
}

async function pintarRed() {
  const q = $("ic-buscar").value.trim();
  if (!q) {
    $("ic-buscar").focus();
    return;
  }
  const mio = ++turno;
  $("ic-lista").replaceChildren();
  nota("Buscando…");
  try {
    const ingles = await traducir(q);
    let lista = await buscarEnRed(ingles);
    if (!lista.length && ingles !== q) lista = await buscarEnRed(q);
    if (mio !== turno) return;
    $("ic-lista").replaceChildren();
    if (!lista.length) nota("No he encontrado nada. Prueba con otra palabra, mejor en inglés.");
    else seccion(`Internet: ${ingles}`, lista.map((ic) => boton(ic, ic.id.split(":")[1].replaceAll("-", " "), () => revisar(ic, "", q))));
  } catch (e) {
    if (mio !== turno) return;
    $("ic-lista").replaceChildren();
    nota(e.message);
  }
}

/** Enseña el icono como saldrá impreso antes de usarlo. */
async function revisar(ic, clave = "", nombre = "") {
  candidato = { ic, clave };
  $("ic-revisar").hidden = false;
  $("ic-explorar").hidden = true;
  $("ic-contraste").hidden = !imagen;
  $("ic-nombre").value = ic.nombre || nombre;
  $("ic-nombre").disabled = !!clave;
  $("ic-borrar").hidden = !clave;
  $("ic-usar").textContent = clave ? "Usar" : "Guardar y usar";
  const col = COLECCIONES[(ic.origen || "").split(":")[0]];
  $("ic-origen").textContent = col ? `${col.nombre}, licencia ${col.licencia}` : "";
  try {
    const muestra = await muestraIcono(ic);
    if (candidato?.ic === ic) $("ic-muestra").replaceChildren(vistaEtiqueta(muestra));
  } catch (e) {
    $("ic-muestra").textContent = e.message;
  }
}

function revisarImagen() {
  try {
    $("ic-error").textContent = "";
    revisar(imagenAIcono(imagen, { umbral: +$("ic-umbral").value, invertir: $("ic-invertir").checked }), "", $("ic-nombre").value);
  } catch (e) {
    $("ic-error").textContent = e.message;
  }
}

function explorar() {
  candidato = null;
  imagen = null;
  $("ic-error").textContent = "";
  $("ic-revisar").hidden = true;
  $("ic-explorar").hidden = false;
}

function terminar(clave) {
  const f = alTerminar;
  alTerminar = null;
  $("selector-iconos").close();
  f?.(clave);
}

/** Abre la ventana. Devuelve la clave elegida, "" para automático o null si se cierra. */
export function elegirIcono({ grupos = [], sinIcono = false } = {}) {
  primero = grupos;
  $("ic-buscar").value = "";
  $("ic-auto").textContent = sinIcono ? "Sin icono" : "Automático";
  explorar();
  pintarLocales();
  $("selector-iconos").showModal();
  return new Promise((ok) => (alTerminar = ok));
}

$("ic-buscar").addEventListener("input", pintarLocales);
$("ic-buscar").addEventListener("keydown", (ev) => {
  if (ev.key === "Enter") {
    ev.preventDefault();
    pintarRed();
  }
});
$("ic-red").onclick = pintarRed;
$("ic-auto").onclick = () => terminar("");
$("ic-cerrar").onclick = () => terminar(null);
$("selector-iconos").addEventListener("close", () => {
  if (alTerminar) terminar(null);
});
$("ic-volver").onclick = () => {
  explorar();
};
$("ic-archivo").addEventListener("change", async () => {
  const archivo = $("ic-archivo").files[0];
  $("ic-archivo").value = "";
  if (!archivo) return;
  try {
    imagen = await abrirImagen(archivo);
    $("ic-umbral").value = 128;
    $("ic-invertir").checked = false;
    $("ic-nombre").value = archivo.name.replace(/\.\w+$/, "").slice(0, 30);
    revisarImagen();
    $("ic-revisar").hidden = false;
    $("ic-explorar").hidden = true;
    $("ic-contraste").hidden = false;
  } catch (e) {
    turno++;
    $("ic-lista").replaceChildren();
    nota(e.message);
  }
});
$("ic-umbral").addEventListener("input", revisarImagen);
$("ic-invertir").addEventListener("change", revisarImagen);
$("ic-usar").onclick = () => {
  if (!candidato) return;
  try {
    terminar(candidato.clave || guardarIcono($("ic-nombre").value, candidato.ic));
  } catch (e) {
    $("ic-error").textContent = e.message;
  }
};
$("ic-borrar").onclick = () => {
  borrarIcono(candidato.clave);
  explorar();
  pintarLocales();
};
