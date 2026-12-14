/**
 * Empresa que mira la gerencia (?empresa=codigo | todas). Al entrar: Las Flores, que es la del piloto
 * y la única con su flujo menor registrado. La elección viaja en la dirección al pasar de un módulo a otro.
 */
import type { Catalogos, Negocio, SaldoCuenta } from "@/lib/tipos";

export const EMPRESA_INICIAL = "las-flores";
export const TODAS = "todas";

export interface EmpresaElegida {
  codigo: string;
  /** null: todas juntas. */
  id: number | null;
  nombre: string;
}

export function leerEmpresa(sp: Record<string, string | undefined>, negocios: Negocio[]): EmpresaElegida {
  const activos = negocios.filter((n) => n.activo);
  const n = activos.find((x) => x.codigo === sp.empresa) ?? activos.find((x) => x.codigo === EMPRESA_INICIAL) ?? activos[0];
  if (sp.empresa === TODAS || !n) return { codigo: TODAS, id: null, nombre: "Corporación Las Flores, consolidado" };
  return { codigo: n.codigo, id: n.id, nombre: n.nombre };
}

/**
 * Cajas menores que reciben dinero pero no tienen quien registre sus gastos: su saldo es dinero sin rendir,
 * y mientras siga así la utilidad de esa empresa sale más alta de lo real. Deja de avisar sola al asignar un responsable.
 */
export function gastosSinRegistrar(cat: Catalogos, saldos: SaldoCuenta[], empresa: EmpresaElegida): { nombre: string; monto: number }[] {
  const registran = new Set(cat.perfiles.filter((p) => p.rol === "flujo_menor").map((p) => p.id));
  return cat.cuentas
    .filter((c) => c.activo && c.tipo === "caja_menor" && c.negocio_id !== null && (empresa.id === null || c.negocio_id === empresa.id) && !registran.has(c.responsable_id ?? ""))
    .map((c) => ({ nombre: cat.negocios.find((n) => n.id === c.negocio_id)?.nombre ?? c.nombre, monto: saldos.find((s) => s.cuenta_id === c.id)?.saldo ?? 0 }))
    .filter((x) => x.monto >= 1);
}
