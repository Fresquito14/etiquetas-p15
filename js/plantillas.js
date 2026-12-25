// Motor de plantillas: un SVG de 264x96 con huecos que se rellenan con los campos de la etiqueta.
//
// Sintaxis (la documentación para Claude está en AYUDA_PLANTILLAS):
//   {{campo}} o {{campo|formato}} dentro de <text>. Formatos: corta (16/12), larga (16/12/26),
//     dia (MIÉ), mayus, minus. Los trozos separados por " · " que queden vacíos se quitan solos.
//   <text data-caja="x0 y0 x1 y1" data-tam="min-max" data-lineas="2" data-alinear="izquierda|centro|derecha">
//     ajusta el texto a la caja con el mayor tamaño posible (repartido en hasta N líneas).
//   data-pastilla="radio" (+ data-relleno, data-fondo): rectángulo redondeado detrás del texto,
//     a su medida (pon fill="#fff" al texto).
//   data-fuente="titulo": el texto cambia de letra con el estilo elegido; data-mayus="1": en mayúsculas.
//   <g data-icono="nombre|{{campo}}" data-caja="x y ancho alto" data-color="#000" data-fondo="#fff"/>
//   data-si="a b|c": solo se dibuja si están a Y (b O c); data-si-no="a b": solo si faltan todos.

import { ESTILOS } from "./config.js";
import { completar, diaSemana, fechaCorta, fechaLarga } from "./caducidad.js";
import { analizarSVG, renderSVG } from "./render.js";
import { PLANTILLAS_BASE } from "./plantillas_base.js";

const NS = "http://www.w3.org/2000/svg";

// --------------------------------------------------------------------------- iconos

let ICONOS = null;
export async function cargarIconos() {
  if (!ICONOS) ICONOS = await (await fetch(new URL("../data/iconos.json", import.meta.url))).json();
  return ICONOS;
}
// Los iconos propios (de internet o importados) se guardan en el móvil con la misma forma que los de la app.
const CLAVE_ICONOS = "p15.iconos";
let PROPIOS = null;
export function iconosPropios() {
  if (!PROPIOS) {
    try {
      PROPIOS = JSON.parse(localStorage.getItem(CLAVE_ICONOS) || "{}");
    } catch {
      PROPIOS = {};
    }
  }
  return PROPIOS;
}
function escribirIconos(tabla) {
  try {
    localStorage.setItem(CLAVE_ICONOS, JSON.stringify(tabla));
  } catch {
    throw new Error("No queda sitio en el móvil para guardar más iconos. Borra alguno de los tuyos.");
  }
  PROPIOS = tabla;
}
/** Guarda un icono con el nombre que le dé el usuario y devuelve su clave. */
export function guardarIcono(nombre, { vb, svg, origen = "" }, clave = "") {
  const limpio = normalizar(nombre).replace(/[^a-z0-9_]/g, "") || "icono";
  let id = clave || limpio;
  for (let n = 2; !clave && iconos()[id]; n++) id = `${limpio}_${n}`;
  escribirIconos({ ...iconosPropios(), [id]: { vb, svg, grupo: "propios", alias: [limpio], origen, nombre: nombre.trim() || id } });
  return id;
}
export function borrarIcono(clave) {
  const { [clave]: _, ...resto } = iconosPropios();
  escribirIconos(resto);
}
export const iconos = () => ({ ...iconosPropios(), ...(ICONOS || {}) });

const normalizar = (t) => (t || "").toLowerCase().trim().normalize("NFKD")
  .replace(/[̀-ͯ]/g, "").replace(/[\s-]+/g, "_");

export function buscarIcono(nombre) {
  const tabla = iconos();
  const literal = (nombre || "").trim();
  if (tabla[literal]) return tabla[literal]; // incluye claves de internet como "mdi:sheep"
  const clave = normalizar(nombre);
  if (!clave) return null;
  if (tabla[clave]) return tabla[clave];
  for (const ic of Object.values(tabla)) if (ic.alias?.includes(clave)) return ic;
  return null;
}

// Para deducir el icono del texto: manda el animal («filetes de merluza» es un pez), luego el corte
// («pechugas» sin más es pollo) y por último cualquier otra palabra.
const ANIMALES = new Set(["pollo", "vaca", "cerdo", "pez", "cordero", "pavo", "pato", "conejo", "gamba",
  "cangrejo", "calamar", "pulpo", "mejillon", "jabali", "ciervo"]);
const CORTES = { pechuga: "pollo", ala: "pollo", higado: "pollo", lomo: "cerdo", costilla: "cerdo", albondiga: "vaca", redondo: "vaca" };
const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "con", "y", "en", "a", "al", "para", "sin", "un", "una"]);
const singulares = (p) => [p, ...(p.endsWith("s") ? [p.slice(0, -1)] : []), ...(p.endsWith("es") ? [p.slice(0, -2)] : [])];

/** Clave del icono que mejor encaja con el texto dentro de esos grupos (y de los propios), o "". */
export function sugerirIcono(texto, grupos = []) {
  const palabras = normalizar(texto).replace(/[^a-z0-9_]/g, "_").split("_").filter((p) => p && !VACIAS.has(p)).map(singulares);
  const tabla = Object.entries(iconos()).filter(([n, ic]) => ic.grupo === "propios" || grupos.includes(ic.grupo) ||
    (grupos.includes("comida") && ANIMALES.has(n)));
  const buscar = (formas) => tabla.find(([n, ic]) => formas.includes(n) || ic.alias?.some((a) => formas.includes(a)))?.[0];
  const pares = palabras.slice(1).map((b, i) => palabras[i].flatMap((x) => b.map((y) => `${x}_${y}`)));
  const sueltas = palabras.map(buscar);
  return pares.map(buscar).find(Boolean) || sueltas.find((n) => ANIMALES.has(n)) ||
    (grupos.includes("comida") && palabras.flat().map((p) => CORTES[p]).find(Boolean)) || sueltas.find(Boolean) || "";
}

// --------------------------------------------------------------------------- valores

function formatear(valor, formato) {
  if (valor === undefined || valor === null) return "";
  if (valor instanceof Date) {
    if (formato === "larga") return fechaLarga(valor);
    if (formato === "dia") return diaSemana(valor);
    return fechaCorta(valor);
  }
  const t = String(valor).trim();
  if (formato === "mayus") return t.toUpperCase();
  if (formato === "minus") return t.toLowerCase();
  return t;
}

const hayValor = (v) => v instanceof Date || (v !== undefined && v !== null && String(v).trim() !== "");

function sustituir(texto, valores) {
  const t = texto.replace(/\{\{\s*([\w]+)\s*(?:\|\s*(\w+)\s*)?\}\}/g, (_, c, f) => formatear(valores[c], f));
  return t.split(" · ").map((s) => s.trim()).filter(Boolean).join(" · ").replace(/\s+/g, " ").trim();
}

function cumple(el, valores) {
  const si = el.getAttribute("data-si");
  if (si && !si.trim().split(/\s+/).every((grupo) => grupo.split("|").some((c) => hayValor(valores[c])))) return false;
  const no = el.getAttribute("data-si-no");
  if (no && no.trim().split(/\s+/).some((c) => hayValor(valores[c]))) return false;
  return true;
}

// --------------------------------------------------------------------------- medir texto

const lienzo = document.createElement("canvas").getContext("2d");

function fuenteDe(el) {
  const familia = (el.getAttribute("font-family") || "Barlow Condensed").split(",")[0].replace(/['"]/g, "").trim();
  const peso = el.getAttribute("font-weight") || "400";
  const espacio = parseFloat(el.getAttribute("letter-spacing") || "0") || 0;
  return { familia, peso, espacio };
}

function medir(f, tam, texto) {
  lienzo.font = `${f.peso} ${tam}px "${f.familia}"`;
  lienzo.letterSpacing = `${f.espacio}px`;
  const m = lienzo.measureText(texto);
  return { ancho: m.width - (texto.length ? f.espacio : 0), bajo: m.actualBoundingBoxDescent };
}

function altoMayus(f, tam) {
  lienzo.font = `${f.peso} ${tam}px "${f.familia}"`;
  return lienzo.measureText("H").actualBoundingBoxAscent;
}

function partir(f, tam, palabras, anchoMax, n) {
  const ancho = (t) => medir(f, tam, t).ancho;
  const todo = palabras.join(" ");
  if (n === 1) return ancho(todo) <= anchoMax ? [todo] : null;
  if (palabras.length < n) return null;
  // Reparto en n líneas que minimiza la línea más larga (n pequeño: búsqueda exhaustiva).
  let mejor = null;
  let mejorAncho = Infinity;
  const probar = (desde, quedan, acc) => {
    if (quedan === 1) {
      const lineas = [...acc, palabras.slice(desde).join(" ")];
      const w = Math.max(...lineas.map(ancho));
      if (w <= anchoMax && w < mejorAncho) {
        mejor = lineas;
        mejorAncho = w;
      }
      return;
    }
    for (let i = desde + 1; i <= palabras.length - quedan + 1; i++) {
      probar(i, quedan - 1, [...acc, palabras.slice(desde, i).join(" ")]);
    }
  };
  probar(0, n, []);
  return mejor;
}

function recortar(f, tam, texto, anchoMax) {
  if (medir(f, tam, texto).ancho <= anchoMax) return texto;
  while (texto && medir(f, tam, texto + "…").ancho > anchoMax) texto = texto.slice(0, -1);
  return texto.trimEnd() + "…";
}

/** Ajusta un <text data-caja> a su caja: tamaño, líneas, posición y pastilla. */
function ajustar(el, texto) {
  const [x0, y0, x1, y1] = el.getAttribute("data-caja").trim().split(/[\s,]+/).map(Number);
  const [tMin, tMax] = (el.getAttribute("data-tam") || "10-60").split("-").map(Number);
  const maxLineas = Math.max(1, parseInt(el.getAttribute("data-lineas") || "1", 10));
  const alinear = el.getAttribute("data-alinear") || "centro";
  const inter = parseFloat(el.getAttribute("data-interlineado") || "1.0");
  const pastilla = el.hasAttribute("data-pastilla");
  const relleno = pastilla ? parseFloat(el.getAttribute("data-relleno") || "6") : 0;
  const f = fuenteDe(el);
  const anchoCaja = x1 - x0 - 2 * relleno;
  const altoCaja = y1 - y0;
  const palabras = texto.split(/\s+/).filter(Boolean);

  let lineas = null;
  let tam = tMax;
  let alto = 0;
  for (tam = tMax; tam >= tMin; tam -= 0.5) {
    const cap = altoMayus(f, tam);
    for (let n = 1; n <= maxLineas && !lineas; n++) {
      const l = partir(f, tam, palabras, anchoCaja, n);
      if (!l) continue;
      const a = cap + (n - 1) * tam * inter + medir(f, tam, l[n - 1]).bajo * 0.6;
      if (a <= altoCaja) {
        lineas = l;
        alto = a;
      }
    }
    if (lineas) break;
  }
  if (!lineas) {
    tam = tMin;
    lineas = [recortar(f, tam, texto, anchoCaja)];
    alto = altoMayus(f, tam);
  }

  const cap = altoMayus(f, tam);
  const anchos = lineas.map((l) => medir(f, tam, l).ancho);
  const anchoTexto = Math.max(...anchos);
  let x;
  let ancla;
  let px0;
  if (alinear === "izquierda") {
    x = x0 + relleno;
    ancla = "start";
    px0 = x0;
  } else if (alinear === "derecha") {
    x = x1 - relleno;
    ancla = "end";
    px0 = x1 - anchoTexto - 2 * relleno;
  } else {
    x = (x0 + x1) / 2;
    ancla = "middle";
    px0 = x - anchoTexto / 2 - relleno;
  }
  const primera = y0 + (altoCaja - alto) / 2 + cap;

  el.setAttribute("font-size", tam);
  el.setAttribute("text-anchor", ancla);
  el.textContent = "";
  lineas.forEach((l, i) => {
    const ts = el.ownerDocument.createElementNS(NS, "tspan");
    ts.setAttribute("x", x);
    ts.setAttribute("y", (primera + i * tam * inter).toFixed(2));
    ts.textContent = l;
    el.append(ts);
  });

  if (pastilla) {
    const r = el.ownerDocument.createElementNS(NS, "rect");
    r.setAttribute("x", px0);
    r.setAttribute("y", y0);
    r.setAttribute("width", anchoTexto + 2 * relleno);
    r.setAttribute("height", altoCaja);
    r.setAttribute("rx", el.getAttribute("data-pastilla") || "6");
    r.setAttribute("fill", el.getAttribute("data-fondo") || "#000");
    el.before(r);
  }
}

function ponerIcono(g, valores) {
  const nombre = sustituir(g.getAttribute("data-icono") || "", valores);
  const ic = buscarIcono(nombre);
  if (!ic) {
    g.remove();
    return;
  }
  const [x, y, w, h] = g.getAttribute("data-caja").trim().split(/[\s,]+/).map(Number);
  const tinta = g.getAttribute("data-color") || "#000";
  const fondo = g.getAttribute("data-fondo") || "#fff";
  const marcado = ic.svg.replaceAll("TINTA", tinta).replaceAll("FONDO", fondo);
  const sub = new DOMParser().parseFromString(
    `<svg xmlns="${NS}" x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${ic.vb}" ` +
    `preserveAspectRatio="xMidYMid meet" fill="${tinta}" color="${tinta}">${marcado}</svg>`, "image/svg+xml");
  g.append(g.ownerDocument.importNode(sub.documentElement, true));
}

// --------------------------------------------------------------------------- relleno

/**
 * Rellena la plantilla y devuelve {raiz (elemento SVG listo para renderSVG), valores}.
 * campos: los datos de la etiqueta. opciones: {estilo, autor}.
 */
export function rellenar(plantilla, campos = {}, { estilo, autor } = {}) {
  let valores = { ...campos };
  let deCategoria = "";
  if (plantilla.comida) {
    const c = completar({ ...campos, plantilla: undefined }, autor);
    valores = { ...valores, ...c, icono: campos.icono };
    deCategoria = c.icono;
  }
  if (!hayValor(valores.icono) && plantilla.iconosDe) {
    const principal = plantilla.campos.find((c) => c.obligatorio);
    valores.icono = sugerirIcono(String(campos[principal?.nombre] || ""), plantilla.iconosDe);
  }
  if (!hayValor(valores.icono)) valores.icono = deCategoria;
  if (!hayValor(valores.icono) && plantilla.icono) valores.icono = plantilla.icono;

  const raiz = analizarSVG(plantilla.svg);
  const est = estilo && ESTILOS[estilo];

  for (const el of [...raiz.querySelectorAll("[data-si], [data-si-no]")]) {
    if (!cumple(el, valores)) el.remove();
  }
  for (const g of [...raiz.querySelectorAll("[data-icono]")]) {
    if (raiz.contains(g)) ponerIcono(g, valores);
  }
  for (const el of [...raiz.querySelectorAll("text")]) {
    let texto = sustituir(el.textContent, valores);
    if (!texto) {
      el.remove();
      continue;
    }
    if (est && el.getAttribute("data-fuente") === "titulo") {
      el.setAttribute("font-family", est.familia);
      el.setAttribute("font-weight", est.peso);
      if (est.mayus) texto = texto.toUpperCase();
    }
    if (el.hasAttribute("data-mayus")) texto = texto.toUpperCase();
    if (el.hasAttribute("data-caja")) ajustar(el, texto);
    else el.textContent = texto;
  }
  // Quita los atributos de la plantilla para dejar un SVG limpio.
  for (const el of raiz.querySelectorAll("*")) {
    for (const a of [...el.attributes]) if (a.name.startsWith("data-")) el.removeAttribute(a.name);
  }
  return { raiz, valores };
}

export async function renderPlantilla(plantilla, campos, opciones) {
  const { raiz, valores } = rellenar(plantilla, campos, opciones);
  const { bits } = await renderSVG(raiz);
  return { bits, valores };
}

// --------------------------------------------------------------------------- catálogo

const CLAVE_PROPIAS = "p15.plantillas";

export function plantillasPropias() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_PROPIAS) || "[]");
  } catch {
    return [];
  }
}

export const catalogo = () => [...PLANTILLAS_BASE, ...plantillasPropias()];
export const buscarPlantilla = (id) => catalogo().find((p) => p.id === id);

export function guardarPropia(p) {
  const lista = plantillasPropias().filter((x) => x.id !== p.id);
  lista.push(p);
  localStorage.setItem(CLAVE_PROPIAS, JSON.stringify(lista));
}

export function borrarPropia(id) {
  localStorage.setItem(CLAVE_PROPIAS, JSON.stringify(plantillasPropias().filter((x) => x.id !== id)));
}
