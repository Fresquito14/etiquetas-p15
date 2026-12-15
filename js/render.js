// Del SVG vectorial a los puntos de la impresora: se dibuja a 4x con las fuentes incrustadas,
// se reduce a 264x96 y se umbraliza a blanco y negro puro (1 = negro).

import { ETIQUETA, FUENTES } from "./config.js";

const SS = 4;
const { ancho: W, alto: H } = ETIQUETA;

// --------------------------------------------------------------------------- fuentes

const urlFuente = (archivo) => new URL(`../fonts/${archivo}`, import.meta.url);
let fuentesListas = null;

/** Carga las fuentes en el documento (para medir textos con canvas). */
export function prepararFuentes() {
  if (!fuentesListas) {
    fuentesListas = Promise.all(FUENTES.map(async (f) => {
      const ff = new FontFace(f.familia, `url(${urlFuente(f.archivo)})`, { weight: f.peso });
      await ff.load();
      document.fonts.add(ff);
    }));
  }
  return fuentesListas;
}

const fuentesB64 = new Map();
async function fuenteBase64(archivo) {
  if (!fuentesB64.has(archivo)) {
    const bytes = new Uint8Array(await (await fetch(urlFuente(archivo))).arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    fuentesB64.set(archivo, btoa(bin));
  }
  return fuentesB64.get(archivo);
}

// --------------------------------------------------------------------------- SVG -> bits

/** Comprueba y normaliza el SVG. Lanza Error con un mensaje útil para Claude. */
export function analizarSVG(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const err = doc.querySelector("parsererror");
  if (err) {
    const detalle = err.textContent.replace(/^.*?error[s]?:?/i, "").slice(0, 160);
    throw new Error(`SVG mal formado: ${detalle}`);
  }
  const raiz = doc.documentElement;
  if (raiz.localName !== "svg") throw new Error("El elemento raíz debe ser <svg>.");
  for (const el of raiz.querySelectorAll("script, foreignObject, image, iframe")) el.remove();
  if (!raiz.getAttribute("viewBox")) raiz.setAttribute("viewBox", `0 0 ${W} ${H}`);
  return raiz;
}

function lienzoGrande() {
  const c = document.createElement("canvas");
  c.width = W * SS;
  c.height = H * SS;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  return [c, ctx];
}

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

/** Dibuja un SVG (texto o elemento raíz) y devuelve {bits}. */
export async function renderSVG(svg) {
  const raiz = typeof svg === "string" ? analizarSVG(svg) : svg;
  raiz.setAttribute("width", W * SS);
  raiz.setAttribute("height", H * SS);
  const texto = new XMLSerializer().serializeToString(raiz);
  // Incrusta las fuentes que se usan (un SVG dentro de <img> no carga nada de fuera).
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
  const marcas = [];
  for (let mm = 5; mm < W / 8; mm += 5) {
    marcas.push(`<rect x="${mm * 8 - 1}" y="${H - (mm % 10 === 0 ? 14 : 8)}" width="2" height="14"/>`);
  }
  return renderSVG(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="none" stroke="#000" stroke-width="2"/>
    ${marcas.join("")}
    <polygon points="10,30 22,10 34,30"/>
    <text x="${W / 2}" y="52" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="40">ARRIBA</text>
    <text x="${W - 8}" y="80" text-anchor="end" font-family="Barlow Condensed" font-weight="600" font-size="16">DCHA</text>
  </svg>`);
}

// --------------------------------------------------------------------------- salida

/** Canvas con los bits (negro sobre blanco), ampliado `escala` veces sin suavizar. */
export function bitsACanvas(bits, escala = 1) {
  const base = document.createElement("canvas");
  base.width = W;
  base.height = H;
  const bctx = base.getContext("2d");
  const img = bctx.createImageData(W, H);
  for (let i = 0; i < bits.length; i++) {
    const v = bits[i] ? 0 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  bctx.putImageData(img, 0, 0);
  if (escala === 1) return base;
  const c = document.createElement("canvas");
  c.width = W * escala;
  c.height = H * escala;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, c.width, c.height);
  return c;
}

export function bitsAPngBase64(bits, escala = 2) {
  return bitsACanvas(bits, escala).toDataURL("image/png").split(",")[1];
}
