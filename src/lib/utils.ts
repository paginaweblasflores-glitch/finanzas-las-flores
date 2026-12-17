/** Fechas y formatos. Todo en hora de Lima y en soles. */

export const ZONA = "America/Lima";

export const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Fecha de hoy en Lima, formato AAAA-MM-DD. */
export function hoyLima(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Periodo AAAA-MM a partir de una fecha AAAA-MM-DD. */
export function periodoDe(fecha: string): string {
  return fecha.slice(0, 7);
}

/** Valida un periodo AAAA-MM; si no es válido devuelve el respaldo. */
export function periodoValido(valor: string | undefined | null, respaldo: string): string {
  return valor && /^\d{4}-(0[1-9]|1[0-2])$/.test(valor) ? valor : respaldo;
}

/** Rango para la hoja: el mes, o todo su año en la vista «Todo el año». */
export function rangoDeVista(periodo: string, todoAnio: boolean): { desde: string; hasta: string } {
  return todoAnio ? { desde: `${periodo.slice(0, 4)}-01-01`, hasta: `${periodo.slice(0, 4)}-12-31` } : rangoDePeriodo(periodo);
}

export function rangoDePeriodo(periodo: string): { desde: string; hasta: string } {
  const [a, m] = periodo.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${periodo}-01`, hasta: `${periodo}-${String(ultimo).padStart(2, "0")}` };
}

export function moverPeriodo(periodo: string, meses: number): string {
  const [a, m] = periodo.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + meses, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function nombrePeriodo(periodo: string): string {
  const [a, m] = periodo.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
}

const fmtSoles = new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtEntero = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 });

/** S/ 1,234.50 */
export function soles(valor: number, moneda: "PEN" | "USD" = "PEN"): string {
  const signo = valor < 0 ? "-" : "";
  return `${signo}${moneda === "USD" ? "US$" : "S/"} ${fmtSoles.format(Math.abs(valor))}`;
}

/** Monto sin símbolo, 2 decimales. */
export function monto(valor: number): string {
  return fmtSoles.format(valor);
}

/** Compacto para gráficos: 12.5 mil, 1.2 M */
export function compacto(valor: number): string {
  const abs = Math.abs(valor);
  const signo = valor < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${signo}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)} M`;
  if (abs >= 1_000) return `${signo}${fmtEntero.format(abs / 1_000)} mil`;
  return `${signo}${fmtEntero.format(abs)}`;
}

export function porcentaje(valor: number | null | undefined, decimales = 1): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return "—";
  return `${(valor * 100).toFixed(decimales)}%`;
}

/** 15 jun. 2026 */
export function fechaCorta(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${d} ${MESES_CORTOS[m - 1].toLowerCase()}. ${a}`;
}

/** Jueves, 10 de diciembre */
export function fechaLarga(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const texto = new Intl.DateTimeFormat("es-PE", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
  }).format(new Date(Date.UTC(a, m - 1, d)));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function fechaHora(iso: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: ZONA, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export function saludo(): string {
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, hour: "2-digit", hour12: false }).format(new Date()));
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/**
 * Nombre formal de un negocio para documentos: «RUC - RAZÓN SOCIAL (nombre comercial)».
 * En pantallas se usa solo el nombre comercial. Sin RUC propio: solo el nombre comercial.
 */
export function nombreFormal(n: { nombre: string; ruc?: string | null; razon_social?: string | null }): string {
  return n.ruc && n.razon_social ? `${n.ruc} - ${n.razon_social} (${n.nombre})` : n.nombre;
}

export function cx(...clases: (string | false | null | undefined)[]): string {
  return clases.filter(Boolean).join(" ");
}

export function numero(valor: unknown): number {
  const n = typeof valor === "string" ? Number(valor) : (valor as number);
  return Number.isFinite(n) ? n : 0;
}
