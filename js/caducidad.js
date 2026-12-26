// Port de etiquetas/caducidad.py: categoría, caducidad, icono y plantilla por defecto.

const DIAS_SEMANA = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"]; // getDay(): 0 = domingo

let TABLA = null;

export async function cargarTabla() {
  if (!TABLA) {
    const r = await fetch(new URL("../data/caducidades.json?v=11", import.meta.url));
    TABLA = await r.json();
  }
  return TABLA;
}

export function tabla() {
  if (!TABLA) throw new Error("Tabla de caducidades sin cargar");
  return TABLA;
}

function normalizar(texto) {
  return texto.toLowerCase().trim().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replaceAll(" ", "_").replaceAll("-", "_");
}

export function buscarCategoria(texto) {
  if (!texto) return null;
  const clave = normalizar(texto);
  const cats = tabla().categorias;
  if (clave in cats) return clave;
  for (const [nombre, info] of Object.entries(cats)) {
    if ((info.alias || []).map(normalizar).includes(clave)) return nombre;
  }
  for (const palabra of clave.split("_")) {
    if (!palabra) continue;
    for (const [nombre, info] of Object.entries(cats)) {
      if ((info.alias || []).map(normalizar).includes(palabra)) return nombre;
    }
  }
  return null;
}

// --- fechas en hora local, como "YYYY-MM-DD" ---------------------------------

export function hoyISO() {
  return aISO(new Date());
}

export function aISO(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function deISO(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isNaN(d) ? null : d;
}

export function sumarDias(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export const diaSemana = (d) => DIAS_SEMANA[d.getDay()];
const p2 = (n) => String(n).padStart(2, "0");
export const fechaCorta = (d) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
export const fechaLarga = (d) => `${fechaCorta(d)}/${p2(d.getFullYear() % 100)}`;

/** Rellena categoría, fechas (como Date), icono, plantilla y autor. */
export function completar(e, autorPorDefecto = "") {
  const t = tabla();
  const categoria = buscarCategoria(e.categoria) || t.por_defecto || "cocinado";
  const info = t.categorias[categoria];
  const elaboracion = deISO(e.elaboracion) || deISO(hoyISO());
  let caducidad = deISO(e.caducidad);
  if (!caducidad) {
    const dias = /^\d+$/.test(String(e.dias ?? "")) ? Number(e.dias) : Number(info.dias);
    caducidad = sumarDias(elaboracion, dias);
  }
  const icono = e.icono || info.icono || "";
  const plantilla = e.plantilla || info.plantilla || (icono ? "icono" : "dia");
  return {
    ...e, categoria, elaboracion, caducidad, icono, plantilla,
    autor: e.autor || autorPorDefecto || "",
    notas: e.notas || "",
    copias: Math.max(1, Math.min(20, parseInt(e.copias || 1, 10) || 1)),
  };
}
