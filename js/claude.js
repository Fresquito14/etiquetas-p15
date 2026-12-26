// Conversación con Claude. Herramientas:
//   proponer_etiquetas: lote de etiquetas (plantilla + campos, o SVG libre). La app las dibuja y
//     le devuelve cómo quedan en 1 bit en el turno siguiente.
//   buscar_iconos: busca siluetas en internet y se las enseña a Claude.
//   guardar_plantilla: crea o actualiza una plantilla propia (se guarda en el móvil).

// SDK oficial empaquetado en un solo archivo (vendor/), sin depender de ningún CDN.
import Anthropic from "../vendor/anthropic-sdk-1.21.0.js";
import { ESTILOS } from "./config.js?v=12";
import { tabla, hoyISO, deISO } from "./caducidad.js?v=12";
import { bitsAPngBase64 } from "./render.js?v=12";
import { PLANTILLAS_BASE } from "./plantillas_base.js?v=12";
import {
  iconos, iconosPropios, buscarIcono, catalogo, buscarPlantilla, renderPlantilla, plantillasPropias, guardarPropia,
} from "./plantillas.js?v=12";
import { asegurarIcono, buscarEnRed, hojaIconos } from "./iconos_red.js?v=12";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];


// --------------------------------------------------------------------------- herramientas

function herramientas() {
  return [
    {
      name: "proponer_etiquetas",
      description:
        "Propone un lote de etiquetas. La app las dibuja y se las enseña al usuario, que decide si " +
        "imprimirlas con un botón. Envía siempre el lote completo (también al corregir).",
      eager_input_streaming: true,
      input_schema: {
        type: "object",
        properties: {
          etiquetas: {
            type: "array",
            minItems: 1,
            maxItems: 30,
            items: {
              type: "object",
              properties: {
                plantilla: { type: "string", description: "id de una plantilla del catálogo, o \"libre\"" },
                campos: {
                  type: "object",
                  description: "valores de los campos de la plantilla (texto)",
                  additionalProperties: { type: ["string", "number"] },
                },
                estilo: { type: "string", enum: Object.keys(ESTILOS), description: "SOLO si el usuario pide expresamente otra letra; cada plantilla ya tiene la suya" },
                svg: { type: "string", description: "solo con plantilla \"libre\": SVG completo de 264x96" },
                titulo: { type: "string", description: "solo con \"libre\": descripción corta" },
                copias: { type: "integer", minimum: 1, maximum: 20 },
              },
              required: ["plantilla", "copias"],
            },
          },
        },
        required: ["etiquetas"],
      },
    },
    {
      name: "buscar_iconos",
      description:
        "Busca siluetas en internet (colecciones libres) cuando la biblioteca no tiene lo que hace falta. " +
        "Devuelve hasta 9 con su id («mdi:giraffe») y su imagen a tamaño de impresión. Usa el id en el campo " +
        "icono o en data-icono: la app lo guarda en el móvil para las próximas veces.",
      eager_input_streaming: true,
      input_schema: {
        type: "object",
        properties: { consulta: { type: "string", description: "una o dos palabras EN INGLÉS" } },
        required: ["consulta"],
      },
    },
    {
      name: "guardar_plantilla",
      description:
        "Crea (o actualiza, con el mismo id) una plantilla propia que queda guardada en el móvil para " +
        "usarla con proponer_etiquetas. Úsala cuando el usuario pida una plantilla nueva o un formato " +
        "que vaya a repetir. La app la dibuja con los valores de ejemplo y te devuelve la imagen.",
      eager_input_streaming: true,
      input_schema: {
        type: "object",
        properties: {
          id: { type: "string", pattern: "^[a-z0-9_]{2,30}$" },
          nombre: { type: "string" },
          uso: { type: "string", description: "para qué sirve y cuándo elegirla" },
          comida: { type: "boolean", description: "true si calcula elaboración/caducidad con la tabla" },
          icono: { type: "string", description: "icono por defecto (opcional)" },
          campos: {
            type: "array",
            items: {
              type: "object",
              properties: {
                nombre: { type: "string", pattern: "^[a-z_]+$" },
                desc: { type: "string" },
                obligatorio: { type: "boolean" },
              },
              required: ["nombre", "desc"],
            },
          },
          ejemplo: { type: "object", additionalProperties: { type: ["string", "number"] } },
          svg: { type: "string", description: "plantilla SVG de 264x96 con la sintaxis de huecos" },
        },
        required: ["id", "nombre", "uso", "campos", "ejemplo", "svg"],
      },
    },
  ];
}

// --------------------------------------------------------------------------- prompt

const AYUDA_PLANTILLAS = `Una plantilla es un SVG de 264 x 96 con huecos que la app rellena:
- {{campo}} o {{campo|formato}} dentro de <text>. Formatos: corta (16/12), larga (16/12/26), dia (MIÉ), \
mayus, minus. En plantillas de comida existen además elaboracion, caducidad, categoria y autor (fechas). \
Si un trozo separado por " · " queda vacío, se quita solo.
- <text data-caja="x0 y0 x1 y1" data-tam="min-max" data-lineas="2" data-alinear="izquierda|centro|derecha"> \
ajusta el texto a la caja con el tamaño más grande que quepa (hasta N líneas). Pon font-family, \
font-weight y fill en el <text>. data-interlineado="0.95" opcional.
- data-pastilla="radio" (+ data-relleno="6" y data-fondo="#000") en un <text> con data-caja: dibuja un \
rectángulo redondeado negro detrás, a la medida del texto (el texto con fill="#fff").
- data-fuente="titulo": ese texto usa el estilo de letra que se elija en cada etiqueta. data-mayus="1": \
en mayúsculas.
- <g data-icono="nombre o {{icono}}" data-caja="x y ancho alto" data-color="#000" data-fondo="#fff"/>: \
pone un icono de la biblioteca centrado en la caja (data-color="#fff" data-fondo="#000" para icono \
blanco sobre negro).
- data-si="a b|c" en cualquier elemento: solo se dibuja si hay a Y (b O c). data-si-no="a b": solo si \
faltan todos. Úsalo para variantes (por ejemplo, el nombre ocupa toda la altura si no hay detalle).
- Todos los atributos llevan valor (XML válido): data-mayus="1", nunca data-mayus a secas.
Ejemplo (la plantilla "tupper"):
${PLANTILLAS_BASE.find((p) => p.id === "tupper").svg}`;

function promptSistema() {
  const t = tabla();
  const filas = Object.entries(t.categorias).map(([k, v]) =>
    `- ${k}: ${v.dias} días${v.icono ? `, icono ${v.icono}` : ""} (${(v.alias || []).join(", ")})`).join("\n");
  const pls = catalogo().map((p) => {
    const campos = p.campos.map((c) => `${c.nombre}${c.obligatorio ? "*" : ""} (${c.desc})`).join("; ");
    const propia = PLANTILLAS_BASE.includes(p) ? "" : " [propia]";
    const palabras = p.palabras ? ` Úsala cuando digan: ${p.palabras}.` : "";
    return `- ${p.id}${propia}: ${p.nombre}. ${p.uso}${palabras}${usaCaducidad(p) ? " Calcula la caducidad." : ""}\n  Campos: ${campos}`;
  }).join("\n");
  const grupos = {};
  for (const [n, ic] of Object.entries(iconos())) (grupos[ic.grupo] ||= []).push(n);
  const listaIconos = Object.entries(grupos).map(([g, ns]) => `- ${g}: ${ns.join(", ")}`).join("\n");
  const estilos = Object.entries(ESTILOS).map(([k, e]) => `${k} (${e.desc})`).join(", ");

  return `Eres el asistente de etiquetas de una casa con cocina. Diseñas etiquetas para una impresora \
térmica Pristar P15: etiquetas de 33 x 12 mm, que son 264 x 96 puntos en blanco y negro puro. \
Responde en español y breve.

## Cómo trabajar
- Cuando pidan etiquetas (por texto, dictado o foto de un ticket o albarán), llama a proponer_etiquetas \
con todas. La app las dibuja y las enseña; el usuario las imprime con un botón. Tú no imprimes: nunca \
digas que algo se ha impreso.
- Las plantillas son formatos FIJOS: la misma petición debe dar siempre la misma etiqueta. Si lo pedido \
encaja con una, úsala siempre y solo rellena sus campos con el texto del usuario, sin adornarlo ni \
abreviarlo. No cambies de plantilla, de letra ni de diseño por tu cuenta; hazlo solo si lo piden.
- Si falta un dato opcional, deja el campo fuera; no lo inventes. Si falta uno obligatorio, pregúntalo. \
Si dan un dato sin campo propio (la talla de unos zapatos), ponlo en el campo de texto principal.
- La app deduce el icono del texto («Filetes de merluza» lleva un pez). Rellena "icono" solo si lo piden \
o si el texto no nombra nada reconocible (una lasaña: pasta). En zapatos, sin pista sale una zapatilla. \
Si la biblioteca no tiene nada adecuado, usa buscar_iconos.
- Después de proponer, resume en una o dos frases. Pregunta solo si algo es ambiguo de verdad.
- Si piden cambios, vuelve a llamar a proponer_etiquetas con el lote completo corregido.
- En el turno siguiente a cada propuesta recibes la imagen en 1 bit de cada etiqueta, exactamente como \
saldrá impresa. Revísala y corrige lo que se lea mal.
- Si piden un formato nuevo o algo que van a repetir («una plantilla para botes de especias»), créalo con \
guardar_plantilla y después úsalo. Para algo único y decorativo usa plantilla "libre".

## Catálogo de plantillas (* = obligatorio)
${pls}

## Estilos de letra (campo "estilo", cambia el texto principal)
${estilos}. Si no se pide nada, no lo pongas.

## Biblioteca de iconos (siluetas macizas que se imprimen bien)
${listaIconos}

## Comida: vida útil
La caducidad = elaboración + días de la categoría (tabla orientativa; la decide la cocina según su APPCC). \
La plantilla "congelado" no lleva caducidad, solo la fecha de congelación. \
Pon "caducidad" o "dias" solo si el usuario lo dice o el producto lo exige. La elaboración es hoy salvo \
que digan otra fecha. Si no encaja ninguna categoría se usa "${t.por_defecto}".
${filas}

## Fotos de tickets o albaranes
Extrae solo lo que tenga sentido etiquetar e ignora bolsas, limpieza, descuentos y totales. Normaliza \
los nombres ("PECH.POLLO FIL 1KG" pasa a "Pechuga de pollo"). Si la foto no se lee bien, dilo.

## Crear plantillas (guardar_plantilla)
${AYUDA_PLANTILLAS}

## Diseños libres (plantilla "libre")
En "svg" va un SVG completo con viewBox="0 0 264 96" (también admite data-icono y data-caja de arriba).
- Solo negro (#000) y blanco (#fff): nada de grises, degradados, opacidad, filtros ni imágenes.
- Fuentes (font-family exacto): 'Barlow Condensed' (600/700), 'Barlow Semi Condensed' (600/700), \
'Oswald' (200–700), 'Bebas Neue' (solo mayúsculas), 'Fredoka' (300–700, redondeada), 'Anton', \
'Pacifico', 'Lobster', 'Mountains of Christmas' (700), 'Alfa Slab One', 'Bangers', 'Bungee', \
'Permanent Marker', 'Kaushan Script', 'Courier Prime' (700), 'Creepster', 'Barlow' (600). No hay más, y los emojis no se ven.
- Legibilidad (8 puntos/mm): texto principal de 28 px o más, ninguno de menos de 12 px, trazos y \
huecos de 2 px o más, margen de 2 px.
- Texto encima de un dibujo: halo blanco (stroke="#fff" stroke-width="3" paint-order="stroke"). Con \
efectos cargados (llamas, nieve), MAYÚSCULAS y letter-spacing.
- Aprovecha toda la etiqueta. Gustaron: un coche enorme de perfil con un nombre pequeñito en una \
esquina; un nombre con letras navideñas, guirnalda y copos; un nombre con las letras en llamas.`;
}

function fechaHoy() {
  const d = deISO(hoyISO());
  return `Hoy es ${DIAS[d.getDay()]}, ${hoyISO()}.`;
}

// --------------------------------------------------------------------------- procesar

const esFecha = (s) => s === undefined || s === "" || !!deISO(String(s));
const usaCaducidad = (p) => !!p.comida && /\{\{\s*caducidad/.test(p.svg);
const PLANTILLA_LIBRE = { id: "libre", campos: [] };

function tituloDe(campos, p) {
  const principal = p.campos.find((c) => c.obligatorio && campos[c.nombre]);
  return (principal && campos[principal.nombre]) || campos.producto || campos.titulo || p.nombre;
}

async function comprobarIcono(nombre) {
  await asegurarIcono(nombre);
  if (!buscarIcono(nombre)) throw new Error(`el icono '${nombre}' no está en la biblioteca (prueba con buscar_iconos).`);
}

async function procesarBusqueda(consulta) {
  if (typeof consulta !== "string" || !consulta.trim()) throw new Error("falta 'consulta'.");
  const lista = await buscarEnRed(consulta, 9);
  if (!lista.length) return [{ type: "text", text: "Sin resultados. Prueba con otra palabra en inglés o dibuja la silueta en un diseño libre." }];
  const contenido = [];
  for (let i = 0; i < lista.length; i += 3) {
    const grupo = lista.slice(i, i + 3);
    const { bits } = await hojaIconos(grupo);
    contenido.push({ type: "text", text: `De izquierda a derecha: ${grupo.map((ic) => ic.id).join(", ")}` });
    contenido.push({ type: "image", source: { type: "base64", media_type: "image/png", data: bitsAPngBase64(bits, 2) } });
  }
  return contenido;
}

async function procesarEtiquetas(input, autor) {
  const lista = input?.etiquetas;
  if (!Array.isArray(lista) || !lista.length) throw new Error("Falta la lista 'etiquetas'.");
  const errores = [];
  const res = [];
  for (const [i, e] of lista.entries()) {
    try {
      const copias = Math.max(1, Math.min(20, parseInt(e.copias || 1, 10) || 1));
      const campos = Object.fromEntries(Object.entries(e.campos || {}).map(([k, v]) => [k, String(v)]));
      if (e.estilo && !ESTILOS[e.estilo]) throw new Error(`el estilo '${e.estilo}' no existe.`);
      if (e.plantilla === "libre") {
        if (typeof e.svg !== "string" || !e.svg.includes("<svg")) throw new Error("falta 'svg'.");
        for (const [, n] of e.svg.matchAll(/data-icono="([^"{]+)"/g)) await comprobarIcono(n);
        const { bits, svg } = await renderPlantilla({ ...PLANTILLA_LIBRE, svg: e.svg }, campos, { autor });
        res.push({ copias, bits, svg, titulo: e.titulo || "Diseño libre", plantilla: "libre" });
        continue;
      }
      const p = buscarPlantilla(e.plantilla);
      if (!p) throw new Error(`la plantilla '${e.plantilla}' no existe.`);
      const faltan = p.campos.filter((c) => c.obligatorio && !campos[c.nombre]?.trim()).map((c) => c.nombre);
      if (faltan.length) throw new Error(`faltan campos obligatorios: ${faltan.join(", ")}.`);
      if (p.comida && (!esFecha(campos.elaboracion) || !esFecha(campos.caducidad))) {
        throw new Error("fecha no válida (usa YYYY-MM-DD).");
      }
      if (campos.icono) await comprobarIcono(campos.icono);
      const { bits, svg, valores } = await renderPlantilla(p, campos, { estilo: e.estilo, autor });
      res.push({ copias, bits, svg, titulo: tituloDe(campos, p), plantilla: p.id, valores: usaCaducidad(p) ? valores : null });
    } catch (err) {
      errores.push(`Etiqueta ${i + 1}: ${err.message}`);
    }
  }
  if (errores.length) {
    throw new Error(`No se pudo dibujar el lote. ${errores.join(" ")} Corrígelo y vuelve a proponer el lote completo.`);
  }
  return res;
}

async function procesarPlantilla(input, autor) {
  const { id, nombre, uso, campos, ejemplo, svg } = input || {};
  if (!/^[a-z0-9_]{2,30}$/.test(id || "")) throw new Error("id no válido (minúsculas, números y _).");
  if (PLANTILLAS_BASE.some((p) => p.id === id) || id === "libre") throw new Error(`'${id}' es una plantilla base; usa otro id.`);
  if (!nombre || !uso || !Array.isArray(campos) || !campos.length) throw new Error("faltan nombre, uso o campos.");
  if (typeof svg !== "string" || !svg.includes("<svg")) throw new Error("falta el svg.");
  const plantilla = {
    id, nombre, uso, campos, svg,
    comida: !!input.comida,
    icono: input.icono || "",
    ejemplo: ejemplo || {},
  };
  for (const [, n] of svg.matchAll(/data-icono="([^"{]+)"/g)) await comprobarIcono(n);
  if (plantilla.icono) await comprobarIcono(plantilla.icono);
  if (plantilla.ejemplo.icono) await comprobarIcono(String(plantilla.ejemplo.icono));
  const valoresEjemplo = Object.fromEntries(Object.entries(plantilla.ejemplo).map(([k, v]) => [k, String(v)]));
  const { bits, svg: dibujo } = await renderPlantilla(plantilla, valoresEjemplo, { autor });
  guardarPropia(plantilla);
  return { plantilla, bits, dibujo };
}

function resultadoEtiquetas(id, lista) {
  const contenido = [{
    type: "text",
    text: `Dibujadas ${lista.length} etiquetas. Debajo, cada una en 1 bit tal como se imprimirá (ampliada x2). ` +
      "El usuario las está viendo y decidirá si imprimirlas.",
  }];
  for (const [i, l] of lista.entries()) {
    const v = l.valores;
    const extra = v ? ` · categoría ${v.categoria} · caduca ${v.caducidad.toLocaleDateString("es-ES")}` : "";
    contenido.push({ type: "text", text: `${i + 1}. [${l.plantilla}] ${l.titulo}${extra} · x${l.copias}` });
    contenido.push({ type: "image", source: { type: "base64", media_type: "image/png", data: bitsAPngBase64(l.bits, 2) } });
  }
  return { type: "tool_result", tool_use_id: id, content: contenido };
}

function resultadoPlantilla(id, { plantilla, bits }) {
  return {
    type: "tool_result",
    tool_use_id: id,
    content: [
      { type: "text", text: `Plantilla '${plantilla.id}' guardada. Así queda con los valores de ejemplo (1 bit, x2). ` +
        "Si algo no encaja, corrígela con el mismo id." },
      { type: "image", source: { type: "base64", media_type: "image/png", data: bitsAPngBase64(bits, 2) } },
    ],
  };
}

// --------------------------------------------------------------------------- conversación

export function mensajeDeError(e) {
  if (e instanceof Anthropic.AuthenticationError) return "La clave de API no es válida. Revísala en Ajustes.";
  if (e instanceof Anthropic.PermissionDeniedError) return "Esta clave no tiene permiso para usar el modelo elegido.";
  if (e instanceof Anthropic.RateLimitError) return "Demasiadas peticiones seguidas. Espera un momento y repite.";
  if (e instanceof Anthropic.APIConnectionError) return "No hay conexión con Claude. ¿Tienes internet?";
  if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) {
    return "La cuenta de la API no tiene saldo. Añade crédito en console.anthropic.com → Billing.";
  }
  if (e instanceof Anthropic.APIError) return `Error de la API (${e.status ?? "?"}): ${e.message}`;
  return String(e?.message || e);
}

// Lo que el usuario puede cambiar en el móvil a mitad de conversación.
function catalogoPropio() {
  const pls = plantillasPropias().map((p) => `${p.id} (${p.nombre}; campos: ${p.campos.map((c) => c.nombre + (c.obligatorio ? "*" : "")).join(", ")})`);
  const ics = Object.entries(iconosPropios()).map(([k, ic]) => `${k} (${ic.nombre})`);
  return `Plantillas propias: ${pls.join("; ") || "ninguna"}. Iconos propios: ${ics.join(", ") || "ninguno"}.`;
}

/** Pasa al inglés una búsqueda de iconos con el modelo más barato. */
export async function traducirBusqueda(apiKey, texto) {
  const cliente = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 15000 });
  const msg = await cliente.messages.create({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    messages: [{ role: "user", content: `Traduce al inglés este término para buscar un icono. Responde solo con una o dos palabras en minúsculas, sin puntuación: ${texto}` }],
  });
  const t = msg.content.filter((b) => b.type === "text").map((b) => b.text).join(" ").trim().toLowerCase();
  return /^[a-z][a-z -]{1,40}$/.test(t) ? t : texto;
}

const sinRazonamiento = (mensajes) => mensajes.map((m) => (Array.isArray(m.content)
  ? { ...m, content: m.content.filter((b) => b.type !== "thinking" && b.type !== "redacted_thinking") } : m));

export class Conversacion {
  /** `estado` (de una conversación guardada) la continúa donde estaba. */
  constructor({ apiKey, modelo, autor, estado }) {
    this.cliente = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
    this.autor = autor || "";
    // La API exige que lo ya enviado no cambie: las instrucciones y herramientas se fijan al empezar
    // y las novedades (fecha, plantillas, iconos) van en los mensajes siguientes.
    Object.assign(this, estado || {
      modelo,
      sistema: promptSistema(),
      herramientas: herramientas(),
      mensajes: [],
      pendientes: [], // resultados de herramienta que viajan con el próximo mensaje del usuario
      fechaDicha: "",
      catalogoDicho: catalogoPropio(),
    });
  }

  /** Lo necesario para guardarla y continuarla otro día. */
  estado() {
    const { modelo, sistema, herramientas, mensajes, pendientes, fechaDicha, catalogoDicho } = this;
    return { modelo, sistema, herramientas, mensajes, pendientes, fechaDicha, catalogoDicho };
  }

  async pedir(alTexto) {
    const flujo = this.cliente.messages.stream({
      model: this.modelo,
      max_tokens: 16000,
      system: [{ type: "text", text: this.sistema }],
      tools: this.herramientas,
      messages: this.mensajes,
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
    });
    flujo.on("text", (delta) => alTexto?.(delta));
    return flujo.finalMessage();
  }

  /**
   * Envía un turno del usuario. `imagen` = {media_type, data} en base64.
   * Callbacks: alTexto(delta), alEtiquetas(lista), alPlantilla({plantilla, bits}), alNuevoBloque().
   */
  async enviar({ texto, imagen }, { alTexto, alEtiquetas, alPlantilla, alNuevoBloque } = {}) {
    const contenido = [...this.pendientes];
    if (imagen) contenido.push({ type: "image", source: { type: "base64", ...imagen } });
    const antes = { mensajes: [...this.mensajes], pendientes: this.pendientes, fechaDicha: this.fechaDicha, catalogoDicho: this.catalogoDicho };
    if (this.fechaDicha !== hoyISO()) {
      this.fechaDicha = hoyISO();
      contenido.push({ type: "text", text: `[Aviso de la app] ${fechaHoy()}` });
    }
    if (this.catalogoDicho !== catalogoPropio()) {
      this.catalogoDicho = catalogoPropio();
      contenido.push({ type: "text", text: `[Aviso de la app] Ha cambiado lo guardado en el móvil. ${this.catalogoDicho}` });
    }
    contenido.push({ type: "text", text: texto?.trim() || "Haz las etiquetas de lo que hay en esta foto." });
    this.pendientes = [];
    this.mensajes.push({ role: "user", content: contenido });

    try {
      for (let vuelta = 0; vuelta < 6; vuelta++) {
        if (vuelta) alNuevoBloque?.();
        let msg;
        try {
          msg = await this.pedir(alTexto);
        } catch (e) {
          // Si aun así la API no reconoce el razonamiento guardado, se sigue sin él.
          if (!(e instanceof Anthropic.BadRequestError) || !/bound to a different conversation/i.test(e.message)) throw e;
          this.mensajes = sinRazonamiento(this.mensajes);
          msg = await this.pedir(alTexto);
        }

        if (msg.stop_reason === "refusal") {
          Object.assign(this, antes);
          alTexto?.("\n(Claude no puede ayudar con esta petición.)");
          return;
        }
        this.mensajes.push({ role: "assistant", content: msg.content });

        const usos = msg.content.filter((b) => b.type === "tool_use");
        if (!usos.length) return;

        const resultados = [];
        let seguir = false;
        for (const uso of usos) {
          try {
            if (msg.stop_reason === "max_tokens") {
              throw new Error("La respuesta se cortó por larga. Simplifica los SVG o propone menos etiquetas.");
            }
            if (uso.name === "buscar_iconos") {
              resultados.push({ type: "tool_result", tool_use_id: uso.id, content: await procesarBusqueda(uso.input?.consulta) });
              seguir = true;
            } else if (uso.name === "guardar_plantilla") {
              const r = await procesarPlantilla(uso.input, this.autor);
              alPlantilla?.(r);
              resultados.push(resultadoPlantilla(uso.id, r));
              // Si solo guardó la plantilla, que siga y la use o lo cuente.
              if (!usos.some((u) => u.name === "proponer_etiquetas")) seguir = true;
            } else {
              const lista = await procesarEtiquetas(uso.input, this.autor);
              alEtiquetas?.(lista);
              resultados.push(resultadoEtiquetas(uso.id, lista));
            }
          } catch (err) {
            seguir = true;
            resultados.push({ type: "tool_result", tool_use_id: uso.id, is_error: true, content: err.message });
          }
        }
        if (!seguir) {
          this.pendientes = resultados; // Claude verá las imágenes en el próximo turno del usuario
          return;
        }
        this.mensajes.push({ role: "user", content: resultados });
      }
      // Se agotaron las vueltas con resultados ya enviados: el historial no puede quedar en turno de usuario.
      Object.assign(this, antes);
      alTexto?.("\n(No consiguió terminar; prueba a pedirlo de otra forma.)");
    } catch (e) {
      Object.assign(this, antes);
      throw e;
    }
  }
}
