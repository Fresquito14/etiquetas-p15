// Juego base de plantillas (264 x 96 puntos = 33 x 12 mm). Sintaxis en plantillas.js.

const S = (cuerpo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 96">${cuerpo}</svg>`;
const TITULO = 'data-fuente="titulo" font-family="Barlow Condensed" font-weight="700"';
const PEQ = 'font-family="Barlow Semi Condensed" font-weight="600"';
const PEQ_B = 'font-family="Barlow Semi Condensed" font-weight="700"';

const CAMPOS_COMIDA = [
  { nombre: "producto", desc: "nombre corto del alimento", obligatorio: true },
  { nombre: "categoria", desc: "clave de la tabla de vida útil (calcula la caducidad)" },
  { nombre: "elaboracion", desc: "YYYY-MM-DD; por defecto hoy" },
  { nombre: "caducidad", desc: "YYYY-MM-DD; solo para forzarla" },
  { nombre: "dias", desc: "días de vida útil; solo para forzarlos" },
  { nombre: "icono", desc: "por defecto sale del texto o de la categoría" },
  { nombre: "notas", desc: "texto corto opcional (alérgenos, lote…)" },
];

// Texto libre: el usuario escribe y elige; el SVG se monta según las opciones.
const TAMANOS = { auto: "10-88", grande: "10-52", mediano: "10-34", pequeno: "10-22" };
function svgTexto({ texto = "", alinear = "centro", tamano = "auto", marco = "no", icono = "", lado = "izquierda" }) {
  const lineas = String(texto).split(/[\n\uE000]/).map((l) => l.trim()).filter(Boolean).join("\uE000")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replaceAll("{{", "{ {");
  const negro = marco === "negro";
  const borde = marco === "marco";
  const [tinta, fondo] = negro ? ["#fff", "#000"] : ["#000", "#fff"];
  const m = negro || borde ? 9 : 3;
  const L = icono ? 74 : 0;
  const x0 = m + (icono && lado !== "derecha" ? L + 7 : 0);
  const x1 = 264 - m - (icono && lado === "derecha" ? L + 7 : 0);
  return S(`
    ${negro ? '<rect width="264" height="96" rx="12"/>' : ""}
    ${borde ? '<rect x="1.5" y="1.5" width="261" height="93" rx="13" fill="none" stroke="#000" stroke-width="3"/>' : ""}
    ${icono ? `<g data-icono="{{icono}}" data-caja="${lado === "derecha" ? 264 - m - L : m} 11 ${L} ${L}" data-color="${tinta}" data-fondo="${fondo}"/>` : ""}
    <text data-caja="${x0} ${m} ${x1} ${96 - m}" data-tinta="1" data-lineas="3" data-tam="${TAMANOS[tamano] || TAMANOS.auto}" data-alinear="${["izquierda", "derecha"].includes(alinear) ? alinear : "centro"}" fill="${tinta}" ${TITULO}>${lineas}</text>`);
}
const TEXTO = {
  id: "texto",
  nombre: "Texto libre",
  palabras: "pon tal cual, solo texto, que ponga",
  uso: "Un texto tal cual, en las líneas que diga el usuario (sepáralas con \\n), con letra, tamaño y marco a elegir.",
  campos: [
    { nombre: "texto", etiqueta: "Texto", desc: "el texto; \\n separa líneas", obligatorio: true, tipo: "parrafo" },
    { nombre: "tamano", etiqueta: "Tamaño", desc: "auto (el mayor que quepa), grande, mediano o pequeno", opciones: { auto: "Máximo", grande: "Grande", mediano: "Mediano", pequeno: "Pequeño" } },
    { nombre: "alinear", etiqueta: "Alineación", desc: "izquierda, centro o derecha", inicial: "centro", opciones: { izquierda: "Izquierda", centro: "Centro", derecha: "Derecha" } },
    { nombre: "marco", etiqueta: "Fondo", desc: "no, marco o negro (letra blanca sobre negro)", opciones: { no: "Liso", marco: "Con marco", negro: "Negro" } },
    { nombre: "icono", desc: "icono opcional", sinAutomatico: true },
    { nombre: "lado", etiqueta: "Lado del icono", desc: "izquierda o derecha", opciones: { izquierda: "Izquierda", derecha: "Derecha" } },
  ],
  ejemplo: { texto: "Escribe\nlo que quieras" },
  svg: "",
  generar: svgTexto,
};

// Las tres de regalo comparten estructura: solo cambian el icono por defecto y la letra del nombre.
const regalo = (id, nombre, palabras, uso, icono, letra, ejemplo) => ({
  id, nombre, palabras, uso, icono,
  campos: [
    { nombre: "para", desc: "para quién es", obligatorio: true },
    { nombre: "de", desc: "de parte de quién (opcional)" },
    { nombre: "mensaje", desc: "mensaje corto opcional («¡Felicidades!»)" },
    { nombre: "icono", desc: `icono; por defecto ${icono}` },
  ],
  ejemplo,
  svg: S(`
    <rect x="1.5" y="1.5" width="261" height="93" rx="13" fill="none" stroke="#000" stroke-width="3"/>
    <g data-icono="{{icono}}" data-caja="11 13 70 70"/>
    <text data-caja="90 9 252 21" data-tam="11-15" letter-spacing="2" ${PEQ_B}>PARA</text>
    <text data-si-no="de mensaje" data-caja="90 26 252 86" data-lineas="2" data-tam="18-54" data-fuente="titulo" ${letra}>{{para}}</text>
    <text data-si="de" data-si-no="mensaje" data-caja="90 25 252 65" data-tam="18-44" data-fuente="titulo" ${letra}>{{para}}</text>
    <text data-si="mensaje" data-si-no="de" data-caja="90 25 252 65" data-tam="18-44" data-fuente="titulo" ${letra}>{{para}}</text>
    <text data-si="de mensaje" data-caja="90 27 252 54" data-tam="16-31" data-fuente="titulo" ${letra}>{{para}}</text>
    <text data-si="de" data-si-no="mensaje" data-caja="90 69 252 88" data-tam="12-19" ${PEQ}>De {{de}}</text>
    <text data-si="mensaje" data-si-no="de" data-caja="90 69 252 88" data-tam="12-19" ${PEQ}>{{mensaje}}</text>
    <text data-si="de mensaje" data-caja="90 57 252 72" data-tam="12-16" ${PEQ}>{{mensaje}}</text>
    <text data-si="de mensaje" data-caja="90 74 252 89" data-tam="12-16" ${PEQ_B}>De {{de}}</text>`),
});
const REGALOS = [
  regalo("regalo", "Regalo", "regalo, para regalar", "Etiqueta de regalo para cualquier ocasión.", "regalo",
    'font-family="Lobster" font-weight="400"', { para: "Mamá", de: "Lucía" }),
  regalo("regalo_navidad", "Regalo de Navidad", "Navidad, Reyes, amigo invisible", "Regalos de Navidad y Reyes.", "arbol_navidad",
    'font-family="Mountains of Christmas" font-weight="700"', { para: "Abuela", de: "Todos", mensaje: "¡Feliz Navidad!" }),
  regalo("regalo_cumple", "Regalo de cumpleaños", "cumpleaños, cumple", "Regalos de cumpleaños.", "tarta_velas",
    'font-family="Fredoka" font-weight="600"', { para: "Pablo", mensaje: "¡Felicidades!" }),
];

export const PLANTILLAS_BASE = [
  TEXTO,
  {
    id: "tupper",
    nombre: "Tupper con icono",
    palabras: "tupper, comida, nevera, ticket",
    iconosDe: ["comida"],
    uso: "Comida en recipientes: icono del alimento, nombre grande, elaboración y caducidad en pastilla negra. La preferida para comida.",
    comida: true,
    icono: "cubiertos",
    campos: CAMPOS_COMIDA,
    ejemplo: { producto: "Pechuga de pollo", categoria: "ave_cruda" },
    svg: S(`
      <g data-icono="{{icono}}" data-caja="3 6 82 84"/>
      <rect x="90" y="8" width="2.5" height="80"/>
      <text data-caja="98 3 261 62" data-lineas="2" data-tam="16-50" ${TITULO}>{{producto}}</text>
      <text data-caja="98 66 150 94" data-tam="11-17" data-alinear="izquierda" ${PEQ}>Elab {{elaboracion}}</text>
      <text data-caja="152 66 262 94" data-tam="13-19" data-alinear="derecha" data-pastilla="7" data-relleno="6" fill="#fff" ${PEQ_B}>CAD {{caducidad}} {{caducidad|dia}}</text>`),
  },
  {
    id: "tupper_dia",
    nombre: "Tupper con día de caducidad",
    uso: "Comida: bloque negro con el DÍA DE LA SEMANA en que caduca (se ve de lejos en la cámara) y el nombre.",
    comida: true,
    campos: CAMPOS_COMIDA,
    ejemplo: { producto: "Salsa boloñesa", categoria: "salsas", notas: "Sin gluten" },
    svg: S(`
      <rect x="0" y="0" width="86" height="96" rx="9"/>
      <text data-caja="4 5 82 17" data-tam="9-14" fill="#fff" font-family="Barlow Condensed" font-weight="600" letter-spacing="1">CADUCA</text>
      <text data-caja="4 22 82 62" data-tam="20-46" fill="#fff" font-family="Barlow Condensed" font-weight="700">{{caducidad|dia}}</text>
      <text data-caja="4 68 82 90" data-tam="14-24" fill="#fff" ${PEQ_B}>{{caducidad}}</text>
      <text data-caja="94 3 260 64" data-lineas="2" data-tam="16-56" ${TITULO}>{{producto}}</text>
      <rect x="94" y="68" width="166" height="2"/>
      <text data-caja="94 73 260 94" data-tam="11-19" data-alinear="izquierda" ${PEQ}>Elab {{elaboracion}} · {{autor}} · {{notas}}</text>`),
  },
  {
    id: "congelado",
    nombre: "Congelado",
    palabras: "congelar, congelado, congelador",
    uso: "Comida para el congelador: animal o alimento en grande, descripción y fecha de congelación. No lleva caducidad.",
    comida: true,
    icono: "copo",
    iconosDe: ["comida"],
    campos: [
      { nombre: "producto", desc: "descripción del producto", obligatorio: true },
      { nombre: "elaboracion", desc: "fecha de congelación, YYYY-MM-DD; por defecto hoy", etiqueta: "Fecha de congelado" },
      { nombre: "icono", desc: "animal o alimento; por defecto sale del texto" },
    ],
    ejemplo: { producto: "Pechugas de pollo" },
    svg: S(`
      <g data-icono="{{icono}}" data-caja="3 6 82 84"/>
      <rect x="90" y="8" width="2.5" height="80"/>
      <text data-caja="98 3 261 57" data-lineas="2" data-tam="16-48" ${TITULO}>{{producto}}</text>
      <rect x="98" y="62" width="163" height="32" rx="7"/>
      <g data-icono="copo" data-caja="102 66 24 24" data-color="#fff" data-fondo="#000"/>
      <text data-caja="129 64 257 92" data-tam="13-21" fill="#fff" ${PEQ_B}>Congelado {{elaboracion|larga}}</text>`),
  },
  {
    id: "tarro",
    nombre: "Tarro de despensa",
    palabras: "tarro, bote, despensa, especias",
    iconosDe: ["comida"],
    uso: "Botes y tarros (harina, arroz, legumbres, especias, café…): marco doble, icono y nombre en mayúsculas; abajo un detalle opcional (p. ej. «Abierto 16/12/26»).",
    icono: "tarro",
    campos: [
      { nombre: "producto", desc: "lo que contiene", obligatorio: true },
      { nombre: "detalle", desc: "línea pequeña opcional: fecha de apertura, origen, «Consumir en 6 meses»…" },
      { nombre: "icono", desc: "icono de la biblioteca (por defecto tarro)" },
    ],
    ejemplo: { producto: "Harina de trigo", detalle: "Abierto 16/12/26", icono: "cereales" },
    svg: S(`
      <rect x="1.5" y="1.5" width="261" height="93" rx="13" fill="none" stroke="#000" stroke-width="3"/>
      <rect x="7" y="7" width="250" height="82" rx="8" fill="none" stroke="#000" stroke-width="1.6"/>
      <g data-icono="{{icono}}" data-caja="15 19 58 58"/>
      <rect x="80" y="20" width="2" height="56"/>
      <text data-si="detalle" data-caja="90 12 250 64" data-lineas="2" data-tam="16-46" data-mayus="1" ${TITULO.replace("Barlow Condensed", "Oswald").replace("700", "600")}>{{producto}}</text>
      <text data-si-no="detalle" data-caja="90 12 250 84" data-lineas="2" data-tam="16-52" data-mayus="1" ${TITULO.replace("Barlow Condensed", "Oswald").replace("700", "600")}>{{producto}}</text>
      <text data-caja="90 67 250 84" data-tam="10-16" ${PEQ}>{{detalle}}</text>`),
  },
  {
    id: "zapatos",
    nombre: "Caja de zapatos",
    palabras: "zapatos, zapatillas, botas, sandalias, calzado",
    uso: "Cajas de zapatos: icono del calzado y el modelo en grande.",
    icono: "zapatilla",
    iconosDe: ["calzado"],
    campos: [
      { nombre: "modelo", desc: "el modelo, tal como lo diga el usuario", obligatorio: true },
      { nombre: "icono", desc: "tipo de calzado; por defecto sale del texto (zapatilla si no se deduce)" },
    ],
    ejemplo: { modelo: "Botines negros de piel" },
    svg: S(`
      <g data-icono="{{icono}}" data-caja="4 8 82 80"/>
      <rect x="91" y="8" width="2.5" height="80"/>
      <text data-caja="99 5 261 88" data-lineas="3" data-tam="16-52" ${TITULO}>{{modelo}}</text>`),
  },
  ...REGALOS,
  {
    id: "percha",
    nombre: "Percha / ropa",
    palabras: "percha, ropa, cajón, armario",
    iconosDe: ["ropa"],
    uso: "Perchas y cajones de ropa: bloque negro con icono, prenda o persona en grande, talla enorme a la derecha y un detalle opcional.",
    icono: "percha",
    campos: [
      { nombre: "prenda", desc: "prenda, sección o persona («Camisas de Pablo»)", obligatorio: true },
      { nombre: "talla", desc: "talla (S, M, 42, 6 años…)" },
      { nombre: "detalle", desc: "línea pequeña opcional (temporada, color…)" },
      { nombre: "icono", desc: "percha, camiseta, camisa, vestido, pantalon, calcetin, bebe… (por defecto percha)" },
    ],
    ejemplo: { prenda: "Camisas de Pablo", talla: "M", detalle: "Verano" },
    svg: S(`
      <rect x="0" y="0" width="62" height="96" rx="9"/>
      <g data-icono="{{icono}}" data-caja="7 24 48 48" data-color="#fff" data-fondo="#000"/>
      <text data-si="talla detalle" data-caja="70 4 196 62" data-lineas="2" data-tam="16-44" ${TITULO}>{{prenda}}</text>
      <text data-si="talla" data-si-no="detalle" data-caja="70 4 196 92" data-lineas="2" data-tam="16-48" ${TITULO}>{{prenda}}</text>
      <text data-si="detalle" data-si-no="talla" data-caja="70 4 260 62" data-lineas="2" data-tam="16-48" ${TITULO}>{{prenda}}</text>
      <text data-si-no="talla detalle" data-caja="70 4 260 92" data-lineas="2" data-tam="16-52" ${TITULO}>{{prenda}}</text>
      <text data-si="talla" data-caja="70 66 196 92" data-tam="11-18" ${PEQ}>{{detalle}}</text>
      <text data-si-no="talla" data-caja="70 66 260 92" data-tam="11-18" ${PEQ}>{{detalle}}</text>
      <g data-si="talla"><rect x="202" y="5" width="58" height="86" rx="10"/></g>
      <text data-si="talla" data-caja="204 10 258 86" data-tam="16-64" fill="#fff" font-family="Oswald" font-weight="700">{{talla}}</text>`),
  },
  {
    id: "nombre",
    nombre: "Nombre para marcar cosas",
    palabras: "nombre, marcar",
    uso: "Marcar objetos, ropa del cole, fiambreras de niños…: nombre grande y simpático con un icono opcional a cada lado.",
    campos: [
      { nombre: "nombre", desc: "el nombre", obligatorio: true },
      { nombre: "icono", desc: "icono opcional (estrella, corazon, balon, gato…)" },
    ],
    ejemplo: { nombre: "Lucía", icono: "estrella" },
    svg: S(`
      <rect x="2" y="2" width="260" height="92" rx="46" fill="none" stroke="#000" stroke-width="3"/>
      <g data-si="icono" data-icono="{{icono}}" data-caja="14 26 44 44"/>
      <g data-si="icono" data-icono="{{icono}}" data-caja="206 26 44 44"/>
      <text data-si="icono" data-caja="62 8 202 88" data-tam="18-62" data-fuente="titulo" font-family="Fredoka" font-weight="600">{{nombre}}</text>
      <text data-si-no="icono" data-caja="26 8 238 88" data-tam="18-64" data-fuente="titulo" font-family="Fredoka" font-weight="600">{{nombre}}</text>`),
  },
  {
    id: "generica",
    nombre: "Genérica",
    uso: "Cualquier otra cosa (cajas, cables, documentos…): icono opcional, título y subtítulo opcional.",
    campos: [
      { nombre: "titulo", desc: "texto principal", obligatorio: true },
      { nombre: "subtitulo", desc: "línea pequeña opcional" },
      { nombre: "icono", desc: "icono opcional de la biblioteca" },
    ],
    ejemplo: { titulo: "Cables y cargadores", subtitulo: "Cajón 2", icono: "caja" },
    svg: S(`
      <g data-si="icono" data-icono="{{icono}}" data-caja="5 10 76 76"/>
      <rect data-si="icono" x="88" y="8" width="2.5" height="80"/>
      <text data-si="icono subtitulo" data-caja="97 3 261 62" data-lineas="2" data-tam="16-50" ${TITULO}>{{titulo}}</text>
      <text data-si="icono" data-si-no="subtitulo" data-caja="97 4 261 92" data-lineas="2" data-tam="16-54" ${TITULO}>{{titulo}}</text>
      <text data-si="icono subtitulo" data-caja="97 66 261 92" data-tam="11-19" data-alinear="izquierda" ${PEQ}>{{subtitulo}}</text>
      <text data-si="subtitulo" data-si-no="icono" data-caja="6 3 258 62" data-lineas="2" data-tam="16-54" ${TITULO}>{{titulo}}</text>
      <text data-si-no="icono subtitulo" data-caja="6 4 258 92" data-lineas="2" data-tam="16-60" ${TITULO}>{{titulo}}</text>
      <text data-si="subtitulo" data-si-no="icono" data-caja="6 66 258 92" data-tam="11-20" ${PEQ}>{{subtitulo}}</text>`),
  },
];
