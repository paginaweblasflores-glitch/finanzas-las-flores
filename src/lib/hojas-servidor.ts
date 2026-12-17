import type { ContextoHoja } from "@/lib/hojas";
import type { Catalogos } from "@/lib/tipos";

/** Catálogo que necesita una hoja: solo las cuentas y conceptos de su flujo. null si el usuario no tiene caja. */
export function contextoHoja(cat: Catalogos, variante: "mayor" | "menor", hoja: "soles" | "dolares", perfilId: string): ContextoHoja | null {
  const caja =
    variante === "menor"
      ? cat.cuentas.find((c) => c.tipo === "caja_menor" && c.activo && c.responsable_id === perfilId)
      : cat.cuentas.find((c) => c.flujo === "mayor" && c.tipo === "efectivo" && c.activo && c.moneda === (hoja === "dolares" ? "USD" : "PEN"));
  if (!caja) return null;
  return {
    negocios: cat.negocios,
    // La hoja de dólares es solo efectivo, sin columnas de bancos
    cuentas: variante === "menor" ? [caja] : cat.cuentas.filter((c) => hoja === "soles" || c.tipo === "caja_menor" || c.id === caja.id),
    // Flujo menor: cada caja con la lista de conceptos de su empresa
    categorias: cat.categorias.filter((c) => c.flujo === variante && (variante === "mayor" || c.negocio_id == null || c.negocio_id === caja.negocio_id)),
    cajaId: caja.id,
    tasaCulqi: cat.parametros.comision_culqi ?? 0.036,
  };
}
