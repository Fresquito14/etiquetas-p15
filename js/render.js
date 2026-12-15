// Diseño de etiquetas en <canvas>: port de etiquetas/render.py + diseños libres en SVG.
// Se dibuja a 4x, se reduce a 264x96 y se pasa a blanco y negro puro (1 = negro).

import { ETIQUETA, FUENTES } from "./config.js";
import { completar, diaSemana, fechaCorta, fechaLarga } from "./caducidad.js";
import { dibujarIcono } from "./iconos.js";

const SS = 4;
const { ancho: W, alto: H } = ETIQUETA;
const NEGRO = "#000";
const BLANCO = "#fff";

// --------------------------------------------------------------------------- fuentes

const urlFuente = (archivo) => new URL(`../fonts/${archivo}`, import.meta.url);
let fuentesListas = null;

export function prepararFuentes() {
  if (!fuentesListas) {
    fuentesListas = Promise.all(FUENTES.map(async (f) => {
      const ff = new FontFace(f.familia, `url(${urlFuente(f.archivo)})`, { weight: String(f.peso) });
      await ff.load();
      document.fonts.add(ff);
    }));
  }
  return fuentesListas;
}

// Variantes de Bahnschrift usadas en Python -> equivalente en la familia Barlow.
const VARIANTES = {
  "Bold Condensed": [700, "Barlow Condensed"],
  "SemiBold Condensed": [600, "Barlow Condensed"],
  "Bold SemiCondensed": [700, "Barlow Semi Condensed"],
  "SemiBold SemiCondensed": [600, "Barlow Semi Condensed"],
  "SemiBold": [600, "Barlow"],
};

let tamActual = 16;
function fuente(ctx, variante, tam) {
  const [peso, familia] = VARIANTES[variante] || VARIANTES["Bold Condensed"];
  ctx.font = `${peso} ${tam}px "${familia}"`;
  tamActual = tam;
}

const ancho = (ctx, t) => ctx.measureText(t).width;

// Ancla "m" de Pillow con las métricas de Bahnschrift (ascendente 0.80, descendente 0.21):
// la línea base queda 0.295 x tamaño por debajo del centro. Así las cajas de las
// plantillas, pensadas para Bahnschrift, encajan igual con Barlow.
function textoAnclado(ctx, texto, x, y, color, alinear = "centro") {
  const base = y + 0.295 * tamActual;
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = alinear === "izquierda" ? "left" : "center";
  ctx.fillText(texto, x, base);
}

// --------------------------------------------------------------------------- texto

function partir(ctx, palabras, anchoMax, maxLineas) {
  const texto = palabras.join(" ");
  if (ancho(ctx, texto) <= anchoMax) return [texto];
  if (maxLineas < 2 || palabras.length < 2) return null;
  let mejor = null;
  let mejorAncho = null;
  for (let i = 1; i < palabras.length; i++) {
    const a = palabras.slice(0, i).join(" ");
    const b = palabras.slice(i).join(" ");
    const w = Math.max(ancho(ctx, a), ancho(ctx, b));
    if (w <= anchoMax && (mejorAncho === null || w < mejorAncho)) {
      mejor = [a, b];
      mejorAncho = w;
    }
  }
  return mejor;
}

function recortar(ctx, texto, anchoMax) {
  if (ancho(ctx, texto) <= anchoMax) return texto;
  while (texto && ancho(ctx, texto + "…") > anchoMax) texto = texto.slice(0, -1);
  return texto.trimEnd() + "…";
}

function textoAjustado(ctx, texto, [x0, y0, x1, y1], {
  variante = "Bold Condensed", maxLineas = 2, tamMax = 64, tamMin = 14, color = NEGRO,
  alinear = "centro", interlineado = 0.92,
} = {}) {
  const anchoCaja = x1 - x0;
  const altoCaja = y1 - y0;
  const palabras = texto.split(/\s+/).filter(Boolean);
  let lineas = null;
  let tam = tamMin;
  for (tam = tamMax; tam >= tamMin; tam--) {
    fuente(ctx, variante, tam);
    const paso = tam * interlineado;
    for (let n = 1; n <= maxLineas; n++) {
      if (n * paso > altoCaja) break;
      lineas = partir(ctx, palabras, anchoCaja, n);
      if (lineas) break;
    }
    if (lineas && lineas.length * paso <= altoCaja) break;
    lineas = null;
  }
  if (!lineas) {
    tam = tamMin;
    fuente(ctx, variante, tam);
    lineas = [recortar(ctx, texto, anchoCaja)];
  }
  const paso = tam * interlineado;
  let y = y0 + (altoCaja - paso * lineas.length) / 2 + paso / 2;
  for (const linea of lineas) {
    textoAnclado(ctx, linea, alinear === "izquierda" ? x0 : (x0 + x1) / 2, y, color, alinear);
    y += paso;
  }
  return tam;
}

function lineaPequena(ctx, texto, caja, {
  variante = "SemiBold SemiCondensed", tamMax = 22, tamMin = 13, color = NEGRO, alinear = "izquierda",
} = {}) {
  textoAjustado(ctx, texto, caja, { variante, maxLineas: 1, tamMax, tamMin, color, alinear, interlineado: 1 });
}

// --------------------------------------------------------------------------- primitivas

function rectRedondo(ctx, x0, y0, x1, y1, r, color) {
  ctx.beginPath();
  ctx.roundRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, r);
  ctx.fillStyle = color;
  ctx.fill();
}

function linea(ctx, x0, y0, x1, y1, grosor, color = NEGRO) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineWidth = grosor;
  ctx.lineCap = "butt";
  ctx.strokeStyle = color;
  ctx.stroke();
}

function copo(ctx, cx, cy, r, color = BLANCO, grosor = 3) {
  for (let k = 0; k < 6; k++) {
    const ang = ((90 + k * 60) * Math.PI) / 180;
    const dx = Math.cos(ang);
    const dy = -Math.sin(ang);
    linea(ctx, cx, cy, cx + dx * r, cy + dy * r, grosor, color);
    const bx = cx + dx * r * 0.58;
    const by = cy + dy * r * 0.58;
    for (const lado of [-1, 1]) {
      const a2 = ang + (lado * 45 * Math.PI) / 180;
      linea(ctx, bx, by, bx + Math.cos(a2) * r * 0.36, by - Math.sin(a2) * r * 0.36, grosor - 1, color);
    }
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, 3, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// --------------------------------------------------------------------------- plantillas

function pie(e, prefijo) {
  return [prefijo, e.autor, e.notas].filter(Boolean).join(" · ");
}

function plantillaDia(ctx, e) {
  const bloque = 86;
  rectRedondo(ctx, 0, 0, bloque, H - 1, 9, NEGRO);
  lineaPequena(ctx, "CADUCA", [4, 3, bloque - 4, 19],
    { variante: "SemiBold Condensed", tamMax: 15, tamMin: 11, color: BLANCO, alinear: "centro" });
  textoAjustado(ctx, diaSemana(e.caducidad), [4, 18, bloque - 4, 66],
    { maxLineas: 1, tamMax: 48, tamMin: 20, color: BLANCO });
  lineaPequena(ctx, fechaCorta(e.caducidad), [4, 66, bloque - 4, 92],
    { variante: "Bold SemiCondensed", tamMax: 24, tamMin: 14, color: BLANCO, alinear: "centro" });
  const x0 = bloque + 8;
  textoAjustado(ctx, e.producto, [x0, 2, W - 4, 66], { tamMax: 60 });
  linea(ctx, x0, 69, W - 4, 69, 2);
  lineaPequena(ctx, pie(e, `Elab ${fechaCorta(e.elaboracion)}`), [x0, 71, W - 4, 94]);
}

function plantillaClasica(ctx, e) {
  textoAjustado(ctx, e.producto, [6, 1, W - 6, 58], { tamMax: 58 });
  linea(ctx, 4, 61, W - 4, 61, 2);
  const medio = Math.floor(W / 2) - 14;
  lineaPequena(ctx, `ELAB ${fechaCorta(e.elaboracion)}`, [6, 64, medio - 4, 94],
    { tamMax: 24, alinear: "centro" });
  rectRedondo(ctx, medio, 64, W - 1, H - 1, 7, NEGRO);
  lineaPequena(ctx, `CAD ${fechaCorta(e.caducidad)} ${diaSemana(e.caducidad)}`, [medio + 4, 64, W - 5, 95],
    { variante: "Bold SemiCondensed", tamMax: 26, color: BLANCO, alinear: "centro" });
}

function plantillaCongelado(ctx, e) {
  const bloque = 70;
  rectRedondo(ctx, 0, 0, bloque, H - 1, 9, NEGRO);
  copo(ctx, bloque / 2, 38, 24);
  lineaPequena(ctx, "CONGELADO", [3, 70, bloque - 3, 92],
    { variante: "Bold Condensed", tamMax: 15, tamMin: 10, color: BLANCO, alinear: "centro" });
  const x0 = bloque + 8;
  textoAjustado(ctx, e.producto, [x0, 2, W - 4, 60], { tamMax: 56 });
  linea(ctx, x0, 62, W - 4, 62, 2);
  lineaPequena(ctx, `Cong ${fechaLarga(e.elaboracion)}`, [x0, 64, W - 4, 79], { tamMax: 17, tamMin: 12 });
  const extra = e.autor ? ` · ${e.autor}` : "";
  lineaPequena(ctx, `Consumir antes ${fechaLarga(e.caducidad)}${extra}`, [x0, 79, W - 4, 95],
    { variante: "Bold SemiCondensed", tamMax: 17, tamMin: 12 });
}

function plantillaSimple(ctx, e) {
  textoAjustado(ctx, e.producto, [6, 2, W - 6, 68], { tamMax: 64 });
  lineaPequena(ctx, pie(e, `Elab ${fechaCorta(e.elaboracion)} · Cad ${fechaCorta(e.caducidad)}`),
    [6, 70, W - 6, 94], { alinear: "centro" });
}

function plantillaIcono(ctx, e) {
  const lado = 84;
  dibujarIcono(ctx, e.icono, 2, Math.floor((H - lado) / 2), lado);
  const sep = lado + 6;
  linea(ctx, sep, 8, sep, H - 8, 2);
  const x0 = sep + 6;
  textoAjustado(ctx, e.producto, [x0, 1, W - 3, 62], { tamMax: 50 });
  const pildora = `CAD ${fechaCorta(e.caducidad)} ${diaSemana(e.caducidad)}`;
  fuente(ctx, "Bold SemiCondensed", 19);
  const anchoP = ancho(ctx, pildora) + 12;
  rectRedondo(ctx, W - anchoP - 1, 66, W - 1, H - 2, 7, NEGRO);
  textoAnclado(ctx, pildora, W - 1 - anchoP / 2, 80, BLANCO);
  lineaPequena(ctx, `Elab ${fechaCorta(e.elaboracion)}`, [x0, 66, W - anchoP - 5, H - 2],
    { tamMax: 19, tamMin: 11 });
}

const PLANTILLAS = {
  icono: plantillaIcono,
  dia: plantillaDia,
  clasica: plantillaClasica,
  congelado: plantillaCongelado,
  simple: plantillaSimple,
};
export const NOMBRES_PLANTILLAS = Object.keys(PLANTILLAS);

// --------------------------------------------------------------------------- 1 bit

function lienzoGrande() {
  const c = document.createElement("canvas");
  c.width = W * SS;
  c.height = H * SS;
  const ctx = c.getContext("2d");
  ctx.fillStyle = BLANCO;
  ctx.fillRect(0, 0, c.width, c.height);
  return [c, ctx];
}

/** Reduce el lienzo 4x a 264x96 y lo umbraliza: Uint8Array con 1 = negro. */
function aBits(grande, umbral = ETIQUETA.umbral) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(grande, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  const bits = new Uint8Array(W * H);
  for (let i = 0; i < bits.length; i++) {
    const gris = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    bits[i] = gris < umbral ? 1 : 0;
  }
  return bits;
}

export function renderAlimento(spec, autor = "") {
  const e = completar(spec, autor);
  const [c, ctx] = lienzoGrande();
  ctx.scale(SS, SS);
  (PLANTILLAS[e.plantilla] || plantillaDia)(ctx, e);
  return { bits: aBits(c), etiqueta: e };
}

// --------------------------------------------------------------------------- SVG libre

const fuentesB64 = new Map();
async function fuenteBase64(archivo) {
  if (!fuentesB64.has(archivo)) {
    const buf = await (await fetch(urlFuente(archivo))).arrayBuffer();
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    fuentesB64.set(archivo, btoa(bin));
  }
  return fuentesB64.get(archivo);
}

/** Comprueba y normaliza el SVG. Lanza Error con un mensaje útil para Claude. */
export function limpiarSVG(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error(`SVG mal formado: ${err.textContent.slice(0, 200)}`);
  const raiz = doc.documentElement;
  if (raiz.localName !== "svg") throw new Error("El elemento raíz debe ser <svg>.");
  for (const el of raiz.querySelectorAll("script, foreignObject, image, iframe")) el.remove();
  if (!raiz.getAttribute("viewBox")) raiz.setAttribute("viewBox", `0 0 ${W} ${H}`);
  raiz.setAttribute("width", W * SS);
  raiz.setAttribute("height", H * SS);
  return raiz;
}

export async function renderLibre(svg) {
  const raiz = limpiarSVG(svg);
  const texto = new XMLSerializer().serializeToString(raiz);
  // Incrusta solo las fuentes que el diseño usa (las de fuera no se cargan en un <img>).
  const reglas = [];
  for (const f of FUENTES) {
    if (texto.includes(f.familia)) {
      reglas.push(`@font-face{font-family:"${f.familia}";font-weight:${f.peso};` +
        `src:url(data:font/ttf;base64,${await fuenteBase64(f.archivo)}) format("truetype");}`);
    }
  }
  if (reglas.length) {
    const estilo = raiz.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "style");
    estilo.textContent = reglas.join("\n");
    raiz.insertBefore(estilo, raiz.firstChild);
  }
  const final = new XMLSerializer().serializeToString(raiz);
  const url = URL.createObjectURL(new Blob([final], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [c, ctx] = lienzoGrande();
    ctx.drawImage(img, 0, 0, W * SS, H * SS);
    return { bits: aBits(c) };
  } catch {
    throw new Error("El navegador no pudo dibujar el SVG (¿atributos o elementos no válidos?).");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --------------------------------------------------------------------------- patrón de prueba

export function renderPrueba() {
  const [c, ctx] = lienzoGrande();
  ctx.scale(SS, SS);
  ctx.strokeStyle = NEGRO;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
  for (let mm = 5; mm < W / 8; mm += 5) {
    linea(ctx, mm * 8, H - 1, mm * 8, H - (mm % 10 === 0 ? 14 : 8), 2);
  }
  ctx.beginPath();
  ctx.moveTo(10, 30);
  ctx.lineTo(22, 10);
  ctx.lineTo(34, 30);
  ctx.closePath();
  ctx.fillStyle = NEGRO;
  ctx.fill();
  fuente(ctx, "Bold Condensed", 40);
  textoAnclado(ctx, "ARRIBA", W / 2, 38, NEGRO);
  fuente(ctx, "SemiBold Condensed", 16);
  ctx.textAlign = "right";
  ctx.fillText("DCHA", W - 8, H - 20 + 0.295 * 16);
  return { bits: aBits(c) };
}

// --------------------------------------------------------------------------- salida

/** Canvas con los bits (negro sobre blanco), ampliado `escala` veces sin suavizar. */
export function bitsACanvas(bits, escala = 1) {
  const c = document.createElement("canvas");
  c.width = W * escala;
  c.height = H * escala;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(W, H);
  for (let i = 0; i < bits.length; i++) {
    const v = bits[i] ? 0 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  if (escala === 1) {
    ctx.putImageData(img, 0, 0);
    return c;
  }
  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  base.getContext("2d").putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, c.width, c.height);
  return c;
}

export function bitsAPngBase64(bits, escala = 2) {
  return bitsACanvas(bits, escala).toDataURL("image/png").split(",")[1];
}
