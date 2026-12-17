/** Cierre de mes: gerencia aprueba en reunión y cada quien cierra lo suyo. */
import { moverPeriodo, periodoDe } from "@/lib/utils";

/** mayor: flujo mayor · caja: una caja menor · administracion: ventas y planilla de una empresa. */
export type Ambito = "mayor" | "caja" | "administracion";

export interface Cierre {
  ambito: Ambito;
  /** mayor: 0 · caja: id de la caja · administracion: id de la empresa */
  ref_id: number;
  anio: number;
  mes: number;
  cerrado_por: string | null;
  cerrado_en: string;
}

/** Primer mes que se cierra con este proceso (lo anterior quedó cerrado al instalarlo). Vale para un ámbito sin cierres. */
export const INICIO_CIERRES = "2026-12";

const llave = (ambito: Ambito, ref: number, periodo: string) => `${ambito}-${ref}-${periodo}`;
const periodoDeCierre = (c: Cierre) => `${c.anio}-${String(c.mes).padStart(2, "0")}`;

/** Consultas rápidas sobre la lista de cierres. */
export function indiceCierres(cierres: Cierre[]) {
  const mapa = new Map(cierres.map((c) => [llave(c.ambito, c.ref_id, periodoDeCierre(c)), c]));
  return {
    /** El cierre de ese mes, si ya se cerró. */
    de: (ambito: Ambito, ref: number, periodo: string) => mapa.get(llave(ambito, ref, periodo)),
    cerrado: (ambito: Ambito, ref: number, periodo: string) => mapa.has(llave(ambito, ref, periodo)),
  };
}

/**
 * Meses ya terminados que ese ámbito aún no cierra, del más antiguo al más reciente (hasta 12):
 * desde su primer mes cerrado (así un mes que gerencia reabrió vuelve a aparecer).
 */
export function mesesPorCerrar(cierres: Cierre[], ambito: Ambito, ref: number, hoy: string): string[] {
  const idx = indiceCierres(cierres);
  const propios = cierres.filter((c) => c.ambito === ambito && c.ref_id === ref).map(periodoDeCierre).sort();
  const desde = propios[0] ?? INICIO_CIERRES;
  const ultimo = moverPeriodo(periodoDe(hoy), -1);
  const lista: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const p = moverPeriodo(ultimo, -i);
    if (p >= desde && !idx.cerrado(ambito, ref, p)) lista.push(p);
  }
  return lista;
}
