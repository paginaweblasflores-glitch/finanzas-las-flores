/**
 * Paleta categórica validada (orden fijo: el color sigue a la entidad).
 * En un archivo sin "use client" para que las páginas del servidor lean los valores
 * (desde un módulo de cliente solo llegarían referencias, y SERIES[i] sería undefined).
 */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const COLOR_INGRESO = SERIES[0];
export const COLOR_EGRESO = SERIES[1];
