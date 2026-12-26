// Port de etiquetas/raster.py: gira la etiqueta y la empaqueta en 1 bit para la P15R.
// Geometría validada: giro antihorario, fila de 96 px sin relleno, 28 filas en blanco al inicio.

import { ETIQUETA } from "./config.js?v=12";

/** bits: Uint8Array W*H (fila a fila, 1 = negro). Devuelve {datos, bytesPorFila, alto}. */
export function aBitmap(bits, W = ETIQUETA.ancho, H = ETIQUETA.alto) {
  // Tras girar 90° a la izquierda: ancho = H, alto = W.
  // Píxel nuevo (x', y') = original (x = W-1-y', y = x').  (Igual que PIL ROTATE_90.)
  const anchoGirada = H;
  const altoGirada = W;
  const cabezal = Math.max(ETIQUETA.cabezalPx, anchoGirada);
  const dx = Math.floor((cabezal - anchoGirada) / 2);
  const dy = Math.max(ETIQUETA.filasInicio, 0);
  const bytesPorFila = Math.ceil(cabezal / 8);
  const alto = altoGirada + dy;
  const datos = new Uint8Array(bytesPorFila * alto);
  for (let yp = 0; yp < altoGirada; yp++) {
    const xo = W - 1 - yp;
    const fila = (yp + dy) * bytesPorFila;
    for (let xp = 0; xp < anchoGirada; xp++) {
      if (bits[xp * W + xo]) {
        const x = xp + dx;
        datos[fila + (x >> 3)] |= 0x80 >> (x & 7); // MSB a la izquierda
      }
    }
  }
  return { datos, bytesPorFila, alto };
}
