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

// Fuentes incluidas (todas libres, OFL/Apache). La clave es el nombre CSS.
export const FUENTES = [
  { familia: "Barlow Condensed", peso: 700, archivo: "BarlowCondensed-Bold.ttf" },
  { familia: "Barlow Condensed", peso: 600, archivo: "BarlowCondensed-SemiBold.ttf" },
  { familia: "Barlow Semi Condensed", peso: 700, archivo: "BarlowSemiCondensed-Bold.ttf" },
  { familia: "Barlow Semi Condensed", peso: 600, archivo: "BarlowSemiCondensed-SemiBold.ttf" },
  { familia: "Barlow", peso: 600, archivo: "Barlow-SemiBold.ttf" },
  { familia: "Anton", peso: 400, archivo: "Anton-Regular.ttf" },
  { familia: "Pacifico", peso: 400, archivo: "Pacifico-Regular.ttf" },
  { familia: "Lobster", peso: 400, archivo: "Lobster-Regular.ttf" },
  { familia: "Mountains of Christmas", peso: 700, archivo: "MountainsofChristmas-Bold.ttf" },
];
