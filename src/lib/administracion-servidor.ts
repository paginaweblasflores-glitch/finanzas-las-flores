/** Empresa y mes de las pantallas de administración. Administración ve solo la suya; gerencia elige. */
import { leerAnios, leerCatalogos, leerCierres } from "@/lib/cache";
import { indiceCierres, mesesPorCerrar } from "@/lib/cierres";
import { EMPRESA_INICIAL } from "@/lib/empresa";
import type { Perfil } from "@/lib/tipos";
import { hoyLima, periodoDe, periodoValido } from "@/lib/utils";

export async function contextoAdministracion(perfil: Perfil, sp: Record<string, string | undefined>) {
  const [cat, aniosBase, cierres] = await Promise.all([leerCatalogos(), leerAnios(), leerCierres()]);
  const hoy = hoyLima();
  const periodo = periodoValido(sp.periodo, periodoDe(hoy));
  const activos = cat.negocios.filter((n) => n.activo);
  const editable = perfil.rol === "administracion";
  const negocio = editable
    ? activos.find((n) => n.id === perfil.negocio_id) ?? null
    : activos.find((n) => n.codigo === sp.empresa) ?? activos.find((n) => n.codigo === EMPRESA_INICIAL) ?? activos[0] ?? null;
  const anio = Number(periodo.slice(0, 4));
  // Mes cerrado por la empresa: se cambia solo con la clave (la base también lo exige)
  const cerrado = negocio ? indiceCierres(cierres).cerrado("administracion", negocio.id, periodo) : false;
  /** Meses terminados que administración aún no cierra. */
  const porCerrar = editable && negocio ? mesesPorCerrar(cierres, "administracion", negocio.id, hoy) : [];
  const anios = [...new Set([...aniosBase, anio, Number(hoy.slice(0, 4))])].sort((a, b) => b - a);
  return {
    hoy, periodo, cerrado, porCerrar, anio, mes: Number(periodo.slice(5, 7)), anios, editable, negocio,
    /** Solo gerencia lleva la empresa en la dirección. */
    empresa: editable ? undefined : negocio?.codigo,
    negocios: editable ? [] : activos,
  };
}
