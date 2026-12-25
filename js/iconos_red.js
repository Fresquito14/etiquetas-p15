// Iconos de fuera: buscador de colecciones libres (Iconify) e importación de imágenes propias.

import { ETIQUETA } from "./config.js";
import { renderSVG } from "./render.js";
import { iconos, guardarIcono } from "./plantillas.js";

const API = "https://api.iconify.design";

// Solo colecciones de siluetas macizas de un color y con licencia que permite usarlas.
export const COLECCIONES = {
  ph: { nombre: "Phosphor", licencia: "MIT" },
  mdi: { nombre: "Material Design Icons", licencia: "Apache 2.0" },
  "fa6-solid": { nombre: "Font Awesome", licencia: "CC BY 4.0" },
  "game-icons": { nombre: "Game Icons", licencia: "CC BY 3.0" },
  tabler: { nombre: "Tabler", licencia: "MIT" },
  fluent: { nombre: "Fluent UI", licencia: "MIT" },
  healthicons: { nombre: "Health Icons", licencia: "MIT" },
  maki: { nombre: "Maki", licencia: "CC0" },
  "fluent-emoji-high-contrast": { nombre: "Fluent Emoji", licencia: "MIT" },
  "uix-solid": { nombre: "UIX Solid", licencia: "MIT" },
  "griddy-icons": { nombre: "Griddy", licencia: "MIT" },
  mingcute: { nombre: "MingCute", licencia: "Apache 2.0" },
  pinhead: { nombre: "Pinhead", licencia: "CC0" },
};

// Fuera los de trazo fino o dos tonos: a 12 mm se pierden.
function macizo(id) {
  const [col, nombre] = id.split(":");
  if (/(^|-)(outline|outlined|light|thin|regular|duotone|off|line)(-|$)/.test(nombre)) return false;
  if (col === "ph" || col === "mingcute") return /-fill$/.test(nombre);
  if (col === "tabler" || col === "griddy-icons") return /-filled$/.test(nombre);
  if (col === "fluent") return /-(24|28|32|48)-filled$/.test(nombre);
  return true;
}

async function pedir(ruta) {
  let r;
  try {
    r = await fetch(API + ruta);
  } catch {
    throw new Error("No hay conexión con el buscador de iconos.");
  }
  if (!r.ok) throw new Error(`El buscador de iconos no responde (${r.status}).`);
  return r.json();
}

/** Descarga iconos por id ("mdi:sheep") y devuelve [{id, vb, svg, origen}]. */
export async function descargarIconos(ids) {
  const porColeccion = {};
  for (const id of ids) {
    const [col, nombre] = id.split(":");
    if (COLECCIONES[col] && /^[a-z0-9-]+$/.test(nombre || "")) (porColeccion[col] ||= []).push(nombre);
  }
  const listas = await Promise.all(Object.entries(porColeccion).map(async ([col, nombres]) => {
    const d = await pedir(`/${col}.json?icons=${nombres.join(",")}`);
    return nombres.map((n) => {
      const alias = d.aliases?.[n];
      const ic = d.icons?.[n] || (alias && d.icons?.[alias.parent]);
      if (!ic) return null;
      const w = ic.width ?? d.width ?? 16;
      const h = ic.height ?? d.height ?? 16;
      return { id: `${col}:${n}`, origen: `${col}:${n}`, vb: `${ic.left ?? 0} ${ic.top ?? 0} ${w} ${h}`,
        svg: ic.body.replaceAll("currentColor", "TINTA") };
    }).filter(Boolean);
  }));
  const todos = new Map(listas.flat().map((i) => [i.id, i]));
  return ids.map((id) => todos.get(id)).filter(Boolean);
}

/** Busca siluetas (la búsqueda es en inglés). */
export async function buscarEnRed(consulta, maximo = 32) {
  const q = new URLSearchParams({ query: consulta.trim(), limit: "160", prefixes: Object.keys(COLECCIONES).join(",") });
  const { icons = [] } = await pedir(`/search?${q}`);
  // El mismo dibujo de Fluent viene en varios tamaños: se deja uno.
  const vistos = new Set();
  const ids = icons.filter(macizo).filter((id) => {
    const base = id.replace(/-(24|28|32|48)-filled$/, "");
    return !vistos.has(base) && vistos.add(base);
  });
  return descargarIconos(ids.slice(0, maximo));
}

/** Si `nombre` es un icono de internet que aún no está guardado, lo descarga y lo guarda. */
export async function asegurarIcono(nombre) {
  const id = (nombre || "").trim();
  if (!id.includes(":") || iconos()[id]) return;
  const [ic] = await descargarIconos([id]);
  if (!ic) throw new Error(`el icono '${id}' no existe.`);
  guardarIcono(id.split(":")[1].replace(/(-\d+)?-fill(ed)?$/, "").replaceAll("-", " "), ic, id);
}

// --------------------------------------------------------------------------- importar

export async function abrirImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("No pude abrir esa imagen. Prueba con un SVG, PNG o JPG.");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * Convierte cualquier imagen (o SVG) en una silueta de un color: se umbraliza, se recorta el
 * margen y se guarda como un trazado de rectángulos, que se puede pintar en negro o en blanco.
 */
export function imagenAIcono(img, { umbral = 128, invertir = false } = {}) {
  const LADO = 192;
  const w0 = img.naturalWidth || LADO;
  const h0 = img.naturalHeight || LADO;
  const k = LADO / Math.max(w0, h0);
  const W = Math.max(1, Math.round(w0 * k));
  const H = Math.max(1, Math.round(h0 * k));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  const negro = (x, y) => {
    const i = (y * W + x) * 4;
    return (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2] < umbral) !== invertir;
  };
  let [x0, y0, x1, y1] = [W, H, 0, 0];
  const abiertos = new Map(); // tramo "x-ancho" -> fila en la que empezó
  const trazos = [];
  for (let y = 0; y <= H; y++) {
    const fila = new Set();
    for (let x = 0; y < H && x < W; x++) {
      if (!negro(x, y)) continue;
      const ini = x;
      while (x < W && negro(x, y)) x++;
      fila.add(`${ini} ${x - ini}`);
      x0 = Math.min(x0, ini);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = y + 1;
    }
    for (const [t, desde] of abiertos) {
      if (fila.has(t)) continue;
      const [tx, tw] = t.split(" ");
      trazos.push(`M${tx} ${desde}h${tw}v${y - desde}h-${tw}z`);
      abiertos.delete(t);
    }
    for (const t of fila) if (!abiertos.has(t)) abiertos.set(t, y);
  }
  if (!trazos.length) throw new Error("La imagen queda en blanco. Mueve el control de contraste.");
  return { vb: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, svg: `<path fill="TINTA" d="${trazos.join("")}"/>`, origen: "importado" };
}

// --------------------------------------------------------------------------- muestras

const pintar = (ic, x, y, lado, tinta, fondo) =>
  `<svg x="${x}" y="${y}" width="${lado}" height="${lado}" viewBox="${ic.vb}" fill="${tinta}" color="${tinta}">` +
  `${ic.svg.replaceAll("TINTA", tinta).replaceAll("FONDO", fondo)}</svg>`;
const hoja = (cuerpo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ETIQUETA.ancho} ${ETIQUETA.alto}">${cuerpo}</svg>`;

/** Un icono tal como se imprimirá: grande, mediano y en blanco sobre negro. */
export const muestraIcono = (ic) => renderSVG(hoja(
  pintar(ic, 8, 7, 82, "#000", "#fff") + pintar(ic, 112, 24, 48, "#000", "#fff") +
  '<rect x="180" y="10" width="76" height="76" rx="9"/>' + pintar(ic, 192, 22, 52, "#fff", "#000")));

/** Hasta tres iconos por hoja, a tamaño de impresión (para que Claude los vea). */
export const hojaIconos = (lista) => renderSVG(hoja(lista.map((ic, i) => pintar(ic, i * 88 + 4, 8, 80, "#000", "#fff")).join("")));

/** Dirección de imagen para enseñar un icono en la interfaz. */
export const urlIcono = (ic) => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ic.vb}" fill="#000" color="#000">` +
  `${ic.svg.replaceAll("TINTA", "#000").replaceAll("FONDO", "#fff")}</svg>`);
