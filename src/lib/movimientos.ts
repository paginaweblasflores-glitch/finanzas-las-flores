import type { Movimiento } from "@/lib/tipos";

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
