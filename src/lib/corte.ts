/**
 * Corte de tiempo para la gerencia, de lo general a lo particular:
 *   Año → Semestre → Trimestre → Mes.
 * Se lee de la URL (?escala=…&anio=…&parte=…). Por defecto: el año en curso completo.
 */
import { MESES_CORTOS } from "@/lib/utils";

export type Escala = "anio" | "semestre" | "trimestre" | "mes";

export const ESCALAS: { valor: Escala; texto: string }[] = [
  { valor: "anio", texto: "Año" },
  { valor: "semestre", texto: "Semestre" },
  { valor: "trimestre", texto: "Trimestre" },
  { valor: "mes", texto: "Mes" },
];

const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Cuántas partes tiene el año en cada escala y cuántos meses dura cada parte. */
const PARTES: Record<Escala, number> = { anio: 1, semestre: 2, trimestre: 4, mes: 12 };

export interface Corte {
  escala: Escala;
  anio: number;
  /** 1 = primer semestre / trimestre / enero… (en "anio" siempre 1) */
  parte: number;
  /** Meses incluidos, 1 a 12 */
  meses: number[];
  /** Texto para títulos: «Año 2026», «1.er semestre 2026», «Junio 2026» */
  etiqueta: string;
  desde: string;
  hasta: string;
}

export function nombreParte(escala: Escala, parte: number, corto = false): string {
  if (escala === "semestre") return corto ? `${parte}.er sem.` : `${parte === 1 ? "1.er" : "2.º"} semestre`;
  if (escala === "trimestre") return corto ? `T${parte}` : `${["1.er", "2.º", "3.er", "4.º"][parte - 1]} trimestre`;
  if (escala === "mes") return corto ? MESES_CORTOS[parte - 1] : MESES_LARGOS[parte - 1];
  return "Año";
}

export function armarCorte(escala: Escala, anio: number, parte: number): Corte {
  const largo = 12 / PARTES[escala];
  const primero = (parte - 1) * largo + 1;
  const meses = Array.from({ length: largo }, (_, i) => primero + i);
  const ultimo = meses[meses.length - 1];
  const finMes = new Date(Date.UTC(anio, ultimo, 0)).getUTCDate();
  const dos = (n: number) => String(n).padStart(2, "0");
  return {
    escala, anio, parte, meses,
    etiqueta: escala === "anio" ? `Año ${anio}` : `${nombreParte(escala, parte)} ${anio}`,
    desde: `${anio}-${dos(primero)}-01`,
    hasta: `${anio}-${dos(ultimo)}-${dos(finMes)}`,
  };
}

/** Lee el corte de la URL. Si falta la parte, usa la que contiene el mes actual. */
export function leerCorte(sp: Record<string, string | undefined>, anios: number[], hoy: string, inicial?: number): Corte {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const escala: Escala = ESCALAS.some((e) => e.valor === sp.escala) ? (sp.escala as Escala) : "anio";
  const anio = anios.includes(Number(sp.anio)) ? Number(sp.anio) : (inicial ?? anioHoy);
  const total = PARTES[escala];
  const porDefecto = anio === anioHoy ? Math.ceil(mesHoy / (12 / total)) : total;
  const pedida = Number(sp.parte);
  const parte = Number.isInteger(pedida) && pedida >= 1 && pedida <= total ? pedida : porDefecto;
  return armarCorte(escala, anio, parte);
}

/** El mismo corte un año antes (para comparar «contra el mismo periodo del año anterior»). */
export function corteAnterior(c: Corte): Corte {
  return armarCorte(c.escala, c.anio - 1, c.parte);
}

export function partesDe(escala: Escala): number {
  return PARTES[escala];
}
