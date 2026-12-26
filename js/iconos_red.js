// Iconos de fuera: buscador de colecciones libres (Iconify) e importación de imágenes propias.

import { ETIQUETA } from "./config.js?v=12";
import { renderSVG } from "./render.js?v=12";
import { iconos, guardarIcono } from "./plantillas.js?v=12";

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

/** Quita los puntos que se apartan menos de `tol` de la recta (Ramer-Douglas-Peucker). */
function simplificar(pts, tol) {
  const quedan = new Uint8Array(pts.length);
  quedan[0] = quedan[pts.length - 1] = 1;
  const pila = [[0, pts.length - 1]];
  while (pila.length) {
    const [i, j] = pila.pop();
    const [ax, ay] = pts[i];
    const dx = pts[j][0] - ax;
    const dy = pts[j][1] - ay;
    const largo = Math.hypot(dx, dy);
    let peor = tol;
    let k = 0;
    for (let n = i + 1; n < j; n++) {
      const px = pts[n][0] - ax;
      const py = pts[n][1] - ay;
      const d = largo ? Math.abs(px * dy - py * dx) / largo : Math.hypot(px, py);
      if (d > peor) {
        peor = d;
        k = n;
      }
    }
    if (k) {
      quedan[k] = 1;
      pila.push([i, k], [k, j]);
    }
  }
  return pts.filter((_, i) => quedan[i]);
}

/**
 * Convierte cualquier imagen (o SVG) en una silueta vectorial de un color: sigue el contorno donde el
 * gris cruza el umbral (marching squares, con interpolación) y lo guarda como trazado.
 */
export function imagenAIcono(img, { umbral = 128, invertir = false } = {}) {
  const LADO = 320;
  const w0 = img.naturalWidth || LADO;
  const h0 = img.naturalHeight || LADO;
  const k = LADO / Math.max(w0, h0);
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  // Tinta > 0 dentro de la silueta; un borde de papel alrededor cierra todos los contornos.
  const W = w + 2;
  const H = h + 2;
  const v = new Float32Array(W * H).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = umbral - (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
      v[(y + 1) * W + x + 1] = (invertir ? -t : t) || -0.01;
    }
  }
  // Cada cruce está en una arista de la rejilla (2*i: hacia la derecha, 2*i+1: hacia abajo) y une dos tramos.
  const vecinos = new Map();
  const unir = (a, b) => {
    for (const [p, q] of [[a, b], [b, a]]) vecinos.has(p) ? vecinos.get(p).push(q) : vecinos.set(p, [q]);
  };
  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const i = y * W + x;
      const [a, b, d, e] = [v[i] > 0, v[i + 1] > 0, v[i + W + 1] > 0, v[i + W] > 0];
      const cruces = [];
      if (a !== b) cruces.push(2 * i);
      if (b !== d) cruces.push(2 * (i + 1) + 1);
      if (d !== e) cruces.push(2 * (i + W));
      if (e !== a) cruces.push(2 * i + 1);
      for (let n = 0; n < cruces.length; n += 2) unir(cruces[n], cruces[n + 1]);
    }
  }
  const punto = (arista) => {
    const i = arista >> 1;
    const j = arista & 1 ? i + W : i + 1;
    const t = v[i] / (v[i] - v[j]);
    const x = (i % W) - 0.5;
    const y = Math.floor(i / W) - 0.5;
    return arista & 1 ? [x, y + t] : [x + t, y];
  };
  const trazos = [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const vistos = new Set();
  for (const inicio of vecinos.keys()) {
    if (vistos.has(inicio)) continue;
    const pts = [];
    let actual = inicio;
    while (actual !== undefined) {
      vistos.add(actual);
      pts.push(punto(actual));
      actual = vecinos.get(actual).find((n) => !vistos.has(n));
    }
    let area = 0;
    pts.forEach(([x, y], n) => {
      const [xs, ys] = pts[(n + 1) % pts.length];
      area += (x * ys - xs * y) / 2;
    });
    if (Math.abs(area) < 6) continue; // motas de polvo o de compresión
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    // Se parte en dos mitades porque el contorno es cerrado (sus extremos coinciden).
    const mitad = pts.length >> 1;
    const curva = [...simplificar(pts.slice(0, mitad + 1), 0.35), ...simplificar([...pts.slice(mitad), pts[0]], 0.35).slice(1, -1)];
    trazos.push(`M${curva.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join("L")}z`);
  }
  if (!trazos.length) throw new Error("La imagen queda en blanco. Mueve el control de contraste.");
  const n1 = (n) => +n.toFixed(1);
  return { vb: `${n1(x0)} ${n1(y0)} ${n1(x1 - x0)} ${n1(y1 - y0)}`, svg: `<path fill="TINTA" fill-rule="evenodd" d="${trazos.join("")}"/>`, origen: "importado" };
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
