// Port de etiquetas/iconos.py: dibujos en una rejilla de 100 x 100.

class Lienzo {
  constructor(ctx, tinta, fondo) {
    this.c = ctx;
    this.t = tinta;
    this.f = fondo;
  }
  color(blanco) {
    return blanco ? this.f : this.t;
  }
  poly(pts, blanco = false) {
    const c = this.c;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = this.color(blanco);
    c.fill();
  }
  elipse(x1, y1, x2, y2, blanco = false) {
    const c = this.c;
    c.beginPath();
    c.ellipse((x1 + x2) / 2, (y1 + y2) / 2, (x2 - x1) / 2, (y2 - y1) / 2, 0, 0, Math.PI * 2);
    c.fillStyle = this.color(blanco);
    c.fill();
  }
  linea(pts, grosor, blanco = false) {
    const c = this.c;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = grosor;
    c.lineJoin = "round";
    c.lineCap = "butt";
    c.strokeStyle = this.color(blanco);
    c.stroke();
  }
  rectRedondo(x1, y1, x2, y2, r, blanco = false, borde = 0) {
    const c = this.c;
    c.beginPath();
    c.roundRect(x1, y1, x2 - x1, y2 - y1, r);
    c.fillStyle = this.color(blanco);
    c.fill();
    if (borde) {
      const m = borde / 2;
      c.beginPath();
      c.roundRect(x1 + m, y1 + m, x2 - x1 - borde, y2 - y1 - borde, Math.max(0, r - m));
      c.lineWidth = borde;
      c.strokeStyle = this.t;
      c.stroke();
    }
  }
}

function pollo(c) {
  c.poly([[30, 60], [6, 30], [16, 33], [12, 18], [24, 31], [24, 16], [36, 40], [36, 52]]);
  c.elipse(20, 38, 80, 84);
  c.poly([[60, 50], [64, 32], [82, 32], [80, 56]]);
  c.elipse(60, 16, 86, 42);
  c.elipse(61, 6, 71, 18);
  c.elipse(68, 3, 78, 15);
  c.elipse(75, 6, 85, 18);
  c.poly([[84, 24], [97, 29], [84, 34]]);
  c.elipse(78, 34, 87, 47);
  c.elipse(70, 21, 78, 29, true);
  c.elipse(73, 23, 77, 27);
  c.linea([[34, 56], [44, 66], [56, 68], [66, 60]], 3.2, true);
  c.linea([[40, 64], [50, 74], [60, 72]], 2.4, true);
  for (const x of [44, 58]) {
    c.linea([[x, 82], [x - 1, 94]], 4);
    c.linea([[x - 1, 94], [x - 8, 97]], 3);
    c.linea([[x - 1, 94], [x + 6, 97]], 3);
  }
}

function vaca(c) {
  c.poly([[26, 26], [14, 15], [17, 7], [26, 15], [34, 21]]);
  c.poly([[74, 26], [86, 15], [83, 7], [74, 15], [66, 21]]);
  c.poly([[23, 30], [5, 29], [4, 38], [15, 43], [26, 40]]);
  c.poly([[77, 30], [95, 29], [96, 38], [85, 43], [74, 40]]);
  c.poly([[20, 33], [10, 33], [11, 37], [20, 37]], true);
  c.poly([[80, 33], [90, 33], [89, 37], [80, 37]], true);
  c.poly([[32, 20], [68, 20], [76, 30], [77, 56], [70, 74], [30, 74], [23, 56], [24, 30]]);
  c.poly([[43, 24], [58, 24], [54, 41], [47, 44], [42, 36]], true);
  c.elipse(31, 41, 41, 51, true);
  c.elipse(34, 44, 39, 49);
  c.elipse(59, 41, 69, 51, true);
  c.elipse(61, 44, 66, 49);
  c.rectRedondo(20, 58, 80, 91, 14, true, 4);
  c.elipse(31, 67, 42, 80);
  c.elipse(58, 67, 69, 80);
}

function pez(c) {
  c.elipse(14, 28, 76, 72);
  c.poly([[70, 50], [96, 26], [90, 50], [96, 74]]);
  c.poly([[36, 30], [50, 14], [58, 32]]);
  c.elipse(24, 40, 34, 50, true);
  c.elipse(27, 43, 31, 47);
  c.linea([[44, 36], [40, 50], [44, 64]], 3, true);
}

function cerdo(c) {
  c.poly([[20, 30], [14, 8], [36, 22]]);
  c.poly([[80, 30], [86, 8], [64, 22]]);
  c.elipse(10, 16, 90, 92);
  c.elipse(30, 34, 40, 44, true);
  c.elipse(60, 34, 70, 44, true);
  c.rectRedondo(28, 52, 72, 82, 15, true);
  c.elipse(37, 60, 46, 74);
  c.elipse(54, 60, 63, 74);
}

const ICONOS = {
  pollo, pavo: pollo, ave: pollo,
  vaca, ternera: vaca, carne: vaca,
  pez, pescado: pez,
  cerdo,
};

export const NOMBRES_ICONOS = ["pollo", "vaca", "cerdo", "pez"];

/** Dibuja el icono en ctx dentro del cuadrado (x, y, lado). Devuelve false si no existe. */
export function dibujarIcono(ctx, nombre, x, y, lado, invertido = false) {
  const fn = ICONOS[(nombre || "").toLowerCase()];
  if (!fn) return false;
  const [tinta, fondo] = invertido ? ["#fff", "#000"] : ["#000", "#fff"];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(lado / 100, lado / 100);
  fn(new Lienzo(ctx, tinta, fondo));
  ctx.restore();
  return true;
}
