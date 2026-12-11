/** Utilidades de servidor para armar las vistas de movimientos. */
import type { FilaExcel } from "@/components/movimientos/tabla-excel";
import type { Diccionarios } from "@/components/movimientos/tabla-movimientos";
import type { Catalogos, Movimiento } from "@/lib/tipos";

export function armarDiccionarios(cat: Catalogos): Diccionarios {
  return {
    cuentas: Object.fromEntries(cat.cuentas.map((c) => [c.id, { nombre: c.nombre, moneda: c.moneda, tipo: c.tipo }])),
    negocios: Object.fromEntries(cat.negocios.map((n) => [n.id, { nombre: n.nombre, color: n.color }])),
    detalles: Object.fromEntries(
      cat.categorias.flatMap((c) => c.subcategorias.map((s) => [s.id, { categoria: c.nombre, detalle: s.nombre }])),
    ),
  };
}

/** Totales del periodo excluyendo anulados y rechazados. */
export function totales(lista: Movimiento[], cuentaVista?: number | null) {
  let ingresos = 0;
  let egresos = 0;
  let entradas = 0;
  let salidas = 0;
  for (const m of lista) {
    if (m.anulado || m.estado === "rechazado") continue;
    if (m.tipo === "ingreso") ingresos += m.importe;
    else if (m.tipo === "egreso") egresos += m.importe;
    else if (cuentaVista) {
      if (m.cuenta_destino_id === cuentaVista && m.estado === "confirmado") entradas += m.importe;
      else if (m.cuenta_id === cuentaVista) salidas += m.importe;
    }
  }
  return { ingresos, egresos, entradas, salidas };
}

/**
 * Cuánto mueve un registro el saldo de la cuenta (misma regla que fin_v_saldos):
 * ingreso suma, egreso resta; un traslado resta al salir (salvo rechazado) y suma al llegar ya confirmado.
 */
export function efecto(m: Movimiento, cuentaId: number): number {
  if (m.anulado) return 0;
  if (m.tipo === "ingreso") return m.importe;
  if (m.tipo === "egreso") return -m.importe;
  if (m.cuenta_id === cuentaId) return m.estado === "rechazado" ? 0 : -m.importe;
  return m.estado === "confirmado" ? m.importe : 0;
}

/** Filas en orden (antiguo → nuevo) con su importe con signo y el saldo después de cada una. */
export function conSaldo(lista: Movimiento[], cuentaId: number, inicial: number | null): FilaExcel[] {
  const filas: FilaExcel[] = [];
  let saldo = inicial;
  for (const m of lista) {
    if (saldo !== null) saldo += efecto(m, cuentaId);
    const entra = m.tipo === "ingreso" || (m.tipo === "transferencia" && m.cuenta_destino_id === cuentaId);
    filas.push({ m, importe: entra ? m.importe : -m.importe, saldo });
  }
  return filas;
}
