/**
 * Color propio de cada banco y medio de pago, tomado de sus sitios oficiales.
 * Se reconoce por el nombre: una cuenta que se agregue después (Interbank, Plin…) sale con el suyo sola.
 * Los de fondo muy vivo van un tono más oscuros para que la letra blanca se lea (4.5:1).
 */
export interface Marca {
  /** Encabezado de columna: el Excel toma de aquí su fondo. */
  cabecera: string;
  /** Marca pequeña junto al nombre. */
  color: string;
}

const MARCAS: [RegExp, Marca][] = [
  [/\byape\b/, { cabecera: "bg-[#742384] text-white", color: "#742384" }],
  [/\bculqi\b/, { cabecera: "bg-[#c25500] text-white", color: "#ec6f00" }],
  [/\bplin\b/, { cabecera: "bg-[#0a7a8c] text-white", color: "#0a7a8c" }],
  [/\b(interbank|ibk)\b/, { cabecera: "bg-[#00843d] text-white", color: "#00a94f" }],
  [/\bbbva\b/, { cabecera: "bg-[#1464a5] text-white", color: "#1464a5" }],
  [/\bscotiabank\b/, { cabecera: "bg-[#c8102e] text-white", color: "#c8102e" }],
  [/\b(nacion|detraccion|detracciones)\b/, { cabecera: "bg-[#c81a00] text-white", color: "#e11e00" }],
  // La cuenta en dólares del BCP lleva el naranja del banco: así no se confunde con la de soles
  [/\bbcp\b.*(us\$|dolares)|dolares.*\bbcp\b/, { cabecera: "bg-[#fc8f00] text-[#1f1300]", color: "#fc8f00" }],
  [/\bbcp\b/, { cabecera: "bg-[#002984] text-white", color: "#002984" }],
];

export function marcaDe(nombre: string): Marca | null {
  const t = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return MARCAS.find(([r]) => r.test(t))?.[1] ?? null;
}
