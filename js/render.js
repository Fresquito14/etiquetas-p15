// Del SVG vectorial a los puntos de la impresora: se dibuja a 8x con las fuentes incrustadas,
// se reduce a 264x96 (media de cada celda) y se umbraliza a blanco y negro puro (1 = negro).

import { ETIQUETA, FUENTES } from "./config.js?v=12";

const SS = 8;
const { ancho: W, alto: H } = ETIQUETA;

// --------------------------------------------------------------------------- fuentes

const urlFuente = (archivo) => new URL(`../fonts/${archivo}`, import.meta.url);
let fuentesListas = null;

/** Carga las fuentes en el documento (para medir textos con canvas). */
export function prepararFuentes() {
  if (!fuentesListas) {
    fuentesListas = Promise.all(FUENTES.map(async (f) => {
      // Si una letra no se descarga se reintenta una vez; que falte no debe impedir usar la app.
      for (let intento = 0; intento < 2; intento++) {
        try {
          const ff = new FontFace(f.familia, `url(${urlFuente(f.archivo)})`, { weight: f.peso });
          await ff.load();
          document.fonts.add(ff);
          return;
        } catch (e) {
          console.warn(`Letra ${f.archivo}:`, e);
        }
      }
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
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  return [c, ctx];
}

function aBits(grande, umbral = ETIQUETA.umbral) {
  // Media exacta de los SS x SS puntos de cada celda: igual en todos los móviles.
  const ancho = W * SS;
  const px = grande.getContext("2d").getImageData(0, 0, ancho, H * SS).data;
  const suma = new Float32Array(W * H);
  for (let y = 0, i = 0; y < H * SS; y++) {
    const fila = Math.floor(y / SS) * W;
    for (let x = 0; x < ancho; x++, i += 4) {
      suma[fila + Math.floor(x / SS)] += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    }
  }
  const corte = umbral * SS * SS;
  return Uint8Array.from(suma, (v) => (v < corte ? 1 : 0));
}

/** Dibuja un SVG en un canvas de W*SS x H*SS, con sus fuentes incrustadas. */
async function dibujar(svg) {
  const raiz = typeof svg === "string" ? analizarSVG(svg) : svg;
  raiz.setAttribute("width", W * SS);
  raiz.setAttribute("height", H * SS);
  const limpio = new XMLSerializer().serializeToString(raiz);
  // Incrusta las fuentes que se usan (un SVG dentro de <img> no carga nada de fuera).
  const reglas = [];
  for (const f of FUENTES) {
    if (limpio.includes(f.familia)) {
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
    return { lienzo: c, svg: limpio };
  } catch {
    throw new Error("El navegador no pudo dibujar el SVG (¿atributos o elementos no válidos?).");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Convierte un SVG en {bits (lo que se imprime), svg (el dibujo vectorial), lienzo (ya pintado)}. */
export async function renderSVG(svg) {
  const d = await dibujar(svg);
  return { bits: aBits(d.lienzo), svg: d.svg, lienzo: d.lienzo };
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

/**
 * Vista de una etiqueta para la pantalla: el diseño vectorial nítido y, al tocar el botón, los puntos
 * que imprime el cabezal. Lo guardado antes de tener el vector solo enseña los puntos.
 * Con `lienzo` (recién dibujado) sale completa al momento; si no, se reserva su sitio y se dibuja del svg.
 */
export function vistaEtiqueta({ bits, svg, lienzo }, { boton = true, enPuntos = false, alCambiar } = {}) {
  const caja = document.createElement("div");
  caja.className = "vista";
  const puntos = bitsACanvas(bits, 4);
  puntos.className = "puntos";
  caja.append(puntos);
  if (!svg) return caja;
  let diseno = null;
  const b = document.createElement("button");
  const pintar = () => {
    if (diseno) diseno.hidden = enPuntos;
    puntos.hidden = !!diseno && !enPuntos;
    b.textContent = enPuntos ? "Ver diseño" : "Ver puntos de impresión";
  };
  const poner = (c) => {
    c.className = "diseno";
    diseno = c;
    caja.prepend(c);
    puntos.style.visibility = "";
    pintar();
  };
  if (boton) {
    b.type = "button";
    b.className = "ver-puntos";
    b.onclick = () => {
      enPuntos = !enPuntos;
      pintar();
      alCambiar?.(enPuntos);
    };
    caja.append(b);
  }
  pintar();
  if (lienzo) {
    poner(lienzo);
  } else {
    puntos.style.visibility = "hidden";
    dibujar(svg).then((d) => poner(d.lienzo)).catch(() => {
      puntos.style.visibility = ""; // quedan los puntos
      b.remove();
    });
  }
  return caja;
}

export function bitsAPngBase64(bits, escala = 2) {
  return bitsACanvas(bits, escala).toDataURL("image/png").split(",")[1];
}
