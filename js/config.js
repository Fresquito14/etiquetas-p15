// Súbela junto con VERSION en sw.js cada vez que publiques (se ve en ⚙ Ajustes).
export const VERSION_APP = "7 (2.1.2)";

// Parámetros validados en la P15R (copiados de config.yaml del proyecto Python).
export const ETIQUETA = {
  ancho: 264, // 33 mm a 8 puntos/mm
  alto: 96, // 12 mm
  cabezalPx: 96, // ancho de fila enviado (sin relleno)
  filasInicio: 28, // filas en blanco al principio
  giro: "antihorario",
  umbral: 140,
};

export const IMPRESORA = {
  paquete: 180,
  tickMs: 10,
  prefijos: ["P15", "P15R", "P15S", "P7", "P7R", "P1s", "M1", "S15", "S12", "LP15", "LPC74",
    "iSPACE_LP15", "OUT_LPC"],
};

export const MODELOS = [
  { id: "claude-sonnet-5-5", nombre: "Sonnet 5.5 (equilibrado)" },
  { id: "claude-haiku-5-5", nombre: "Haiku 5.5 (barato y rápido)" },
  { id: "claude-opus-5-5", nombre: "Opus 5.5 (mejor diseño)" },
];
export const MODELO_POR_DEFECTO = "claude-sonnet-5-5";

// Fuentes incluidas (todas libres, OFL/Apache). "peso" admite rango en las variables.
export const FUENTES = [
  { familia: "Barlow Condensed", peso: "700", archivo: "BarlowCondensed-Bold.ttf" },
  { familia: "Barlow Condensed", peso: "600", archivo: "BarlowCondensed-SemiBold.ttf" },
  { familia: "Barlow Semi Condensed", peso: "700", archivo: "BarlowSemiCondensed-Bold.ttf" },
  { familia: "Barlow Semi Condensed", peso: "600", archivo: "BarlowSemiCondensed-SemiBold.ttf" },
  { familia: "Barlow", peso: "600", archivo: "Barlow-SemiBold.ttf" },
  { familia: "Oswald", peso: "200 700", archivo: "Oswald.ttf" },
  { familia: "Bebas Neue", peso: "400", archivo: "BebasNeue-Regular.ttf" },
  { familia: "Fredoka", peso: "300 700", archivo: "Fredoka.ttf" },
  { familia: "Anton", peso: "400", archivo: "Anton-Regular.ttf" },
  { familia: "Pacifico", peso: "400", archivo: "Pacifico-Regular.ttf" },
  { familia: "Lobster", peso: "400", archivo: "Lobster-Regular.ttf" },
  { familia: "Mountains of Christmas", peso: "700", archivo: "MountainsofChristmas-Bold.ttf" },
  { familia: "Alfa Slab One", peso: "400", archivo: "AlfaSlabOne-Regular.ttf" },
  { familia: "Bangers", peso: "400", archivo: "Bangers-Regular.ttf" },
  { familia: "Bungee", peso: "400", archivo: "Bungee-Regular.ttf" },
  { familia: "Permanent Marker", peso: "400", archivo: "PermanentMarker-Regular.ttf" },
  { familia: "Kaushan Script", peso: "400", archivo: "KaushanScript-Regular.ttf" },
  { familia: "Courier Prime", peso: "700", archivo: "CourierPrime-Bold.ttf" },
  { familia: "Creepster", peso: "400", archivo: "Creepster-Regular.ttf" },
];

// Letras cursivas unidas: no se pueden recolocar una a una.
export const LETRAS_ENLAZADAS = new Set(["Pacifico", "Lobster", "Kaushan Script"]);

// Estilos de letra para el texto principal de las plantillas (atributo data-fuente="titulo").
export const ESTILOS = {
  cocina: { familia: "Barlow Condensed", peso: 700, desc: "condensada y clara (por defecto)" },
  normal: { familia: "Barlow", peso: 600, desc: "ancho normal, neutra" },
  moderno: { familia: "Oswald", peso: 600, desc: "condensada elegante" },
  rotulado: { familia: "Bebas Neue", peso: 400, mayus: true, desc: "rótulo en mayúsculas" },
  redondo: { familia: "Fredoka", peso: 600, desc: "redondeada y simpática (niños)" },
  impacto: { familia: "Anton", peso: 400, desc: "muy gruesa, tipo Impact" },
  manuscrito: { familia: "Pacifico", peso: 400, desc: "a mano" },
  retro: { familia: "Lobster", peso: 400, desc: "rotulación retro" },
  pincel: { familia: "Kaushan Script", peso: 400, desc: "a pincel" },
  rotulador: { familia: "Permanent Marker", peso: 400, desc: "escrita con rotulador" },
  clasica: { familia: "Alfa Slab One", peso: 400, desc: "gruesa con remates" },
  comic: { familia: "Bangers", peso: 400, desc: "de tebeo" },
  cartel: { familia: "Bungee", peso: 400, mayus: true, desc: "cartel urbano, ancha" },
  maquina: { familia: "Courier Prime", peso: 700, desc: "máquina de escribir" },
  terror: { familia: "Creepster", peso: 400, desc: "Halloween" },
  navidad: { familia: "Mountains of Christmas", peso: 700, desc: "navideña" },
};
