/** Lectura del Score Card (database/54), con RLS por empresa. Null: falta ejecutar el archivo 54. */
import { cacheLife, cacheTag } from "next/cache";
import { ETIQUETA_ADMINISTRACION, faltaTabla } from "@/lib/administracion";
import type { DatosScoreCard } from "@/lib/score-card";
import { clienteConToken, tokenDeSesion } from "@/lib/supabase/token";
import { numero } from "@/lib/utils";

export async function leerScoreCard(negocioId: number): Promise<DatosScoreCard | null> {
  return scoreCardCacheado(await tokenDeSesion(), negocioId);
}
async function scoreCardCacheado(token: string, negocioId: number): Promise<DatosScoreCard | null> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION);
  cacheLife({ stale: 30, revalidate: 120, expire: 900 });
  const sb = clienteConToken(token);
  const p = await sb.from("adm_puntos_venta").select("id, nombre").eq("negocio_id", negocioId).order("orden").order("id");
  if (p.error) {
    if (faltaTabla(p.error)) return null;
    throw new Error(`score card, puntos: ${p.error.message}`);
  }
  const ids = p.data.map((x) => x.id as number);
  const [v, m, r, c, o] = await Promise.all([
    sb.rpc("adm_ventas_por_mes", { p_negocio: negocioId }),
    sb.from("adm_metas").select("punto_id, anio, mes, meta").in("punto_id", ids.length ? ids : [0]),
    sb.from("adm_ventas_resumen").select("anio, mes, ventas, clientes").eq("negocio_id", negocioId).order("anio").order("mes"),
    sb.from("adm_clientes").select("anio, mes, clientes").eq("negocio_id", negocioId).order("anio").order("mes"),
    sb.from("adm_objetivos").select("texto").eq("negocio_id", negocioId).order("orden"),
  ]);
  if (faltaTabla(c.error) || v.error?.code === "PGRST202" || v.error?.code === "42883") return null;
  for (const x of [v, m, r, c, o]) if (x.error) throw new Error(`score card: ${x.error.message}`);
  return {
    puntos: p.data.map((x) => ({ id: x.id, nombre: x.nombre })),
    ventas: ((v.data ?? []) as { anio: number; mes: number; punto_id: number; total: string }[])
      .map((x) => ({ anio: x.anio, mes: x.mes, punto: x.punto_id, total: numero(x.total) })),
    metas: (m.data ?? []).map((x) => ({ anio: x.anio, mes: x.mes, punto: x.punto_id, meta: numero(x.meta) })),
    resumen: (r.data ?? []).map((x) => ({ anio: x.anio, mes: x.mes, ventas: x.ventas == null ? null : numero(x.ventas), clientes: x.clientes })),
    clientes: (c.data ?? []).map((x) => ({ anio: x.anio, mes: x.mes, clientes: x.clientes })),
    objetivos: (o.data ?? []).map((x) => x.texto as string),
  };
}
