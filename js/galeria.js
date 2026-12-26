// Pantalla «Plantillas»: elegir formato, rellenar los huecos, ver la etiqueta e imprimir. Sin Claude.

import { catalogo, renderPlantilla, buscarIcono } from "./plantillas.js?v=12";
import { tabla, hoyISO, deISO } from "./caducidad.js?v=12";
import { vistaEtiqueta } from "./render.js?v=12";
import { ESTILOS } from "./config.js?v=12";
import { elegirIcono } from "./selector_iconos.js?v=12";
import { urlIcono } from "./iconos_red.js?v=12";

const $ = (id) => document.getElementById(id);
let opciones = { autor: () => "", imprimir: async () => {} };
let actual = null; // plantilla abierta
let campos = {};
let estilo = ""; // letra elegida; vacío = la del formato
let vista = null; // {bits, titulo} de lo que se está viendo
let turno = 0;
let enPuntos = false; // se está mirando en puntos
let pintando = null; // promesa mientras se dibuja
let pendiente = false; // ha cambiado algo desde que se empezó a dibujar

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
      b.prepend(vistaEtiqueta(await renderPlantilla(p, ejemplo, {}), { boton: false }));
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
        b.append(c.sinAutomatico ? "Sin icono · tocar para elegir" : "Automático · tocar para elegir");
      }
    };
    b.onclick = async () => {
      const clave = await elegirIcono({ grupos: actual.iconosDe || [], sinIcono: !!c.sinAutomatico });
      if (clave !== null) campos.icono = clave;
      if (campos.icono && !buscarIcono(campos.icono)) campos.icono = ""; // borrado desde el selector
      pintar();
      previa();
    };
    pintar();
    return b;
  }
  if (c.opciones) {
    return segmentos(c.opciones, campos[c.nombre] || c.inicial || Object.keys(c.opciones)[0], (v) => {
      campos[c.nombre] = v;
      previa();
    });
  }
  let el;
  if (c.tipo === "parrafo") {
    el = document.createElement("textarea");
    el.rows = 2;
    el.placeholder = "Escribe aquí. Intro para otra línea.";
  } else if (c.nombre === "categoria" && actual.comida) {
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

/** Botones de elección única. */
function segmentos(opciones, elegida, alElegir) {
  const caja = document.createElement("div");
  caja.className = "segmentos";
  for (const [valor, texto] of Object.entries(opciones)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = texto;
    b.setAttribute("aria-pressed", valor === elegida);
    b.onmousedown = (ev) => ev.preventDefault(); // no quita el foco del texto: el teclado no se cierra
    b.onclick = () => {
      for (const otro of caja.children) otro.setAttribute("aria-pressed", otro === b);
      alElegir(valor);
    };
    caja.append(b);
  }
  return caja;
}

/** Letras a elegir, cada una escrita con la suya. */
function selectorLetra(p) {
  const nombres = Object.fromEntries(Object.keys(ESTILOS).map((k) => [k, mayuscula(k)]));
  const caja = segmentos(p.id === "texto" ? nombres : { "": "La del formato", ...nombres }, estilo, (v) => {
    estilo = v;
    previa();
  });
  caja.classList.add("letras");
  for (const b of caja.children) {
    const e = Object.values(ESTILOS)[[...caja.children].indexOf(b) - (p.id === "texto" ? 0 : 1)];
    if (!e) continue;
    b.style.fontFamily = `"${e.familia}"`;
    b.style.fontWeight = e.peso;
    if (e.mayus) b.style.textTransform = "uppercase";
  }
  return caja;
}

function grupo(titulo, control) {
  // Un <label> con varios botones dentro pulsaría el primero al tocar el título.
  const l = document.createElement(control.className.includes("segmentos") ? "div" : "label");
  l.className = "campo";
  l.append(titulo, control);
  return l;
}

/** Abre directamente el formulario de una plantilla. */
export function abrirFormulario(p) {
  actual = p;
  campos = p.comida ? { elaboracion: hoyISO() } : {};
  estilo = p.id === "texto" ? "cocina" : "";
  $("gal-titulo").textContent = p.nombre;
  $("gal-lista").hidden = true;
  $("gal-form").hidden = false;
  $("gal-volver").hidden = false;
  const controles = p.campos.map((c) =>
    grupo(etiquetaDe(c) + (c.obligatorio || c.opciones || c.nombre === "icono" ? "" : " (opcional)"), controlDe(c)));
  if (p.id === "texto" || p.svg.includes('data-fuente="titulo"')) {
    controles.splice(p.id === "texto" ? 1 : controles.length, 0, grupo("Letra", selectorLetra(p)));
  }
  $("gal-campos").replaceChildren(...controles);
  $("gal-copias").textContent = "1";
  vista = null;
  $("gal-imprimir").disabled = true;
  $("gal-previa").replaceChildren();
  if (!$("galeria").open) $("galeria").showModal();
  $("galeria").scrollTop = 0;
  previa();
}

export function abrirGaleria() {
  actual = null;
  turno++;
  $("gal-titulo").textContent = "Formatos";
  $("gal-lista").hidden = false;
  $("gal-form").hidden = true;
  $("gal-volver").hidden = true;
  if (!$("galeria").open) $("galeria").showModal();
  return pintarLista();
}

/** Redibuja con lo último que haya: si llegan varios cambios seguidos, se salta los intermedios. */
function previa() {
  turno++;
  pendiente = true;
  pintando ||= (async () => {
    try {
      while (pendiente) {
        pendiente = false;
        await pintarPrevia(turno);
      }
    } finally {
      pintando = null;
    }
  })();
  return pintando;
}

// La vista anterior se queda en pantalla hasta tener lista la nueva.
async function pintarPrevia(mio) {
  const p = actual;
  if (!p) return;
  const sinVista = () => {
    vista = null;
    $("gal-imprimir").disabled = true;
  };
  const datos = limpios();
  const obligatorio = p.campos.find((c) => c.obligatorio);
  const falta = p.campos.some((c) => c.obligatorio && !datos[c.nombre]);
  try {
    // Mientras no hay texto se enseña el ejemplo, en gris, y no se puede imprimir.
    const usados = falta ? { ...Object.fromEntries(Object.entries(p.ejemplo || {}).map(([k, v]) => [k, String(v)])), ...datos } : datos;
    if (usados.elaboracion && p.comida && !deISO(usados.elaboracion)) return sinVista();
    if (usados.dias) usados.dias = parseInt(usados.dias, 10);
    const dibujo = await renderPlantilla(p, usados, { autor: opciones.autor(), estilo });
    if (mio !== turno) return;
    $("gal-previa").replaceChildren(vistaEtiqueta(dibujo, { enPuntos, alCambiar: (v) => (enPuntos = v) }));
    $("gal-error").textContent = "";
    $("gal-previa").classList.toggle("ejemplo", falta);
    if (falta) return sinVista();
    vista = { bits: dibujo.bits, titulo: datos[obligatorio?.nombre] || p.nombre };
    $("gal-imprimir").disabled = false;
  } catch (e) {
    if (mio !== turno) return;
    sinVista();
    $("gal-error").textContent = e.message;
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
  await pintando; // que se imprima lo último que se ha escrito
  if (!vista) return;
  const trabajo = { ...vista, copias: +$("gal-copias").textContent };
  $("gal-imprimir").disabled = true;
  $("gal-error").textContent = "Imprimiendo…";
  try {
    await opciones.imprimir([trabajo]);
    $("gal-error").textContent = "Impresa ✓";
  } catch (e) {
    $("gal-error").textContent = e.name === "NotFoundError" ? "" : e.message; // NotFoundError = cerró el selector
  } finally {
    $("gal-imprimir").disabled = !vista;
  }
};

// Con el teclado abierto, el campo en el que se escribe queda siempre justo debajo de la vista previa.
function mostrarCampo() {
  const el = document.activeElement;
  if (!el?.matches("#gal-campos input, #gal-campos textarea")) return;
  const campo = el.getBoundingClientRect();
  const arriba = $("gal-previa").getBoundingClientRect().bottom + 28; // deja ver también el título del campo
  const ver = window.visualViewport;
  const abajo = Math.min(ver ? ver.offsetTop + ver.height : window.innerHeight, $("gal-imprimir").parentElement.getBoundingClientRect().top) - 8;
  if (campo.top < arriba) $("galeria").scrollTop -= arriba - campo.top;
  else if (campo.bottom > abajo) $("galeria").scrollTop += Math.min(campo.bottom - abajo, campo.top - arriba);
}
$("gal-campos").addEventListener("focusin", () => requestAnimationFrame(mostrarCampo));
(window.visualViewport || window).addEventListener("resize", () => requestAnimationFrame(mostrarCampo)); // se abre el teclado
