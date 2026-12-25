// Pantalla «Plantillas»: elegir formato, rellenar los huecos, ver la etiqueta e imprimir. Sin Claude.

import { catalogo, renderPlantilla, buscarIcono } from "./plantillas.js";
import { tabla, hoyISO, deISO } from "./caducidad.js";
import { bitsACanvas } from "./render.js";
import { elegirIcono } from "./selector_iconos.js";
import { urlIcono } from "./iconos_red.js";

const $ = (id) => document.getElementById(id);
let opciones = { autor: () => "", imprimir: async () => {} };
let actual = null; // plantilla abierta
let campos = {};
let vista = null; // {bits, titulo} de lo que se está viendo
let turno = 0;

export function configurarGaleria(o) {
  opciones = o;
}

const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1).replaceAll("_", " ");
const etiquetaDe = (c) => c.etiqueta || ({ elaboracion: "Elaboración", categoria: "Tipo de alimento", dias: "Días que dura", descripcion: "Descripción" }[c.nombre]) || mayuscula(c.nombre);
const limpios = () => Object.fromEntries(Object.entries(campos).filter(([, v]) => String(v).trim()));

async function pintarLista() {
  $("gal-lista").replaceChildren();
  for (const p of catalogo()) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "modelo";
    const t = document.createElement("span");
    t.textContent = p.nombre;
    b.append(t);
    b.onclick = () => abrirFormulario(p);
    $("gal-lista").append(b);
    try {
      const ejemplo = Object.fromEntries(Object.entries(p.ejemplo || {}).map(([k, v]) => [k, String(v)]));
      const { bits } = await renderPlantilla(p, ejemplo, {});
      b.prepend(bitsACanvas(bits, 2));
    } catch { /* sin miniatura, pero se puede abrir */ }
  }
}

function controlDe(c) {
  if (c.nombre === "icono") {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "elige-icono";
    const pintar = () => {
      b.replaceChildren();
      const ic = campos.icono && buscarIcono(campos.icono);
      if (ic) {
        const img = document.createElement("img");
        img.src = urlIcono(ic);
        img.alt = "";
        b.append(img, ic.nombre || campos.icono.replaceAll("_", " "));
      } else {
        b.append("Automático · tocar para elegir");
      }
    };
    b.onclick = async () => {
      const clave = await elegirIcono({ grupos: actual.iconosDe || [] });
      if (clave !== null) campos.icono = clave;
      if (campos.icono && !buscarIcono(campos.icono)) campos.icono = ""; // borrado desde el selector
      pintar();
      previa();
    };
    pintar();
    return b;
  }
  let el;
  if (c.nombre === "categoria" && actual.comida) {
    el = document.createElement("select");
    el.append(new Option("Automático (cocinado)", ""));
    for (const [k, v] of Object.entries(tabla().categorias)) el.append(new Option(`${mayuscula(k)} · ${v.dias} días`, k));
  } else {
    el = document.createElement("input");
    if (actual.comida && (c.nombre === "elaboracion" || c.nombre === "caducidad")) el.type = "date";
    else if (actual.comida && c.nombre === "dias") {
      el.type = "number";
      el.min = 0;
    } else el.autocomplete = "off";
  }
  el.value = campos[c.nombre] || "";
  el.addEventListener("input", () => {
    campos[c.nombre] = el.value;
    previa();
  });
  return el;
}

/** Abre directamente el formulario de una plantilla. */
export function abrirFormulario(p) {
  actual = p;
  campos = p.comida ? { elaboracion: hoyISO() } : {};
  $("gal-titulo").textContent = p.nombre;
  $("gal-lista").hidden = true;
  $("gal-form").hidden = false;
  $("gal-volver").hidden = false;
  $("gal-campos").replaceChildren(...p.campos.map((c) => {
    const l = document.createElement("label");
    l.textContent = etiquetaDe(c) + (c.obligatorio ? "" : c.nombre === "icono" ? "" : " (opcional)");
    l.append(controlDe(c));
    return l;
  }));
  $("gal-copias").textContent = "1";
  if (!$("galeria").open) $("galeria").showModal();
  $("galeria").scrollTop = 0;
  previa();
}

export function abrirGaleria() {
  actual = null;
  turno++;
  $("gal-titulo").textContent = "Plantillas";
  $("gal-lista").hidden = false;
  $("gal-form").hidden = true;
  $("gal-volver").hidden = true;
  if (!$("galeria").open) $("galeria").showModal();
  return pintarLista();
}

async function previa() {
  const mio = ++turno;
  const p = actual;
  const datos = limpios();
  const obligatorio = p.campos.find((c) => c.obligatorio);
  const falta = p.campos.some((c) => c.obligatorio && !datos[c.nombre]);
  $("gal-error").textContent = "";
  vista = null;
  $("gal-imprimir").disabled = true;
  try {
    // Mientras no hay texto se enseña el ejemplo, en gris, y no se puede imprimir.
    const usados = falta ? { ...Object.fromEntries(Object.entries(p.ejemplo || {}).map(([k, v]) => [k, String(v)])), ...datos } : datos;
    if (usados.elaboracion && p.comida && !deISO(usados.elaboracion)) return;
    if (usados.dias) usados.dias = parseInt(usados.dias, 10);
    const { bits } = await renderPlantilla(p, usados, { autor: opciones.autor() });
    if (mio !== turno) return;
    $("gal-previa").replaceChildren(bitsACanvas(bits, 3));
    $("gal-previa").classList.toggle("ejemplo", falta);
    if (falta) return;
    vista = { bits, titulo: datos[obligatorio?.nombre] || p.nombre };
    $("gal-imprimir").disabled = false;
  } catch (e) {
    if (mio === turno) $("gal-error").textContent = e.message;
  }
}

const copias = (d) => {
  $("gal-copias").textContent = Math.max(1, Math.min(20, +$("gal-copias").textContent + d));
};
$("gal-menos").onclick = () => copias(-1);
$("gal-mas").onclick = () => copias(1);
$("gal-volver").onclick = abrirGaleria;
$("gal-cerrar").onclick = () => $("galeria").close();
$("gal-imprimir").onclick = async () => {
  if (!vista) return;
  const trabajo = { ...vista, copias: +$("gal-copias").textContent };
  $("gal-imprimir").disabled = true;
  $("gal-error").textContent = "Imprimiendo…";
  try {
    await opciones.imprimir([trabajo]);
    $("gal-error").textContent = "Impresa ✔";
  } catch (e) {
    $("gal-error").textContent = e.name === "NotFoundError" ? "" : e.message; // NotFoundError = cerró el selector
  } finally {
    $("gal-imprimir").disabled = !vista;
  }
};
