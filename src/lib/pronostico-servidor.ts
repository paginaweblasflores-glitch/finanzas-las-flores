/**
 * Lectura del pronóstico contable (database/29) y de lo pagado de verdad en el flujo menor,
 * con la misma caché por usuario que el resto del sistema: Supabase aplica RLS con su token
 * (cada jefe contable solo ve su empresa; gerencia, todas).
 */
import { cacheLife, cacheTag } from "next/cache";
import { esquemaSupuestos, type Cuota, type Supuestos } from "@/lib/pronostico";
import { conTotal, todasLasPaginas } from "@/lib/paginas";
import { clienteConToken, tokenDeSesion } from "@/lib/supabase/token";
import { numero } from "@/lib/utils";

export const ETIQUETA_PRONOSTICO = "pronostico";
const VIDA = { stale: 30, revalidate: 120, expire: 900 };

const faltaTabla = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";

export interface DatosPronostico {
  /** null: falta ejecutar database/29. */
  listo: boolean;
  /** Años con pronóstico de esta empresa. */
  anios: number[];
  supuestos: Supuestos | null;
  cuotas: Cuota[];
  actualizadoEn: string | null;
}

export async function leerPronostico(negocioId: number, anio: number): Promise<DatosPronostico> {
  return pronosticoCacheado(await tokenDeSesion(), negocioId, anio);
}
async function pronosticoCacheado(token: string, negocioId: number, anio: number): Promise<DatosPronostico> {
  "use cache";
  cacheTag(ETIQUETA_PRONOSTICO);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const [s, c] = await Promise.all([
    sb.from("pro_supuestos").select("anio, datos, actualizado_en").eq("negocio_id", negocioId).order("anio"),
    sb.from("pro_cuotas").select("id, prestamo, vencimiento, amortizacion, interes, seguro, cuota").eq("negocio_id", negocioId).eq("anio", anio).order("vencimiento").order("prestamo"),
  ]);
  if (faltaTabla(s.error) || faltaTabla(c.error)) return { listo: false, anios: [], supuestos: null, cuotas: [], actualizadoEn: null };
  if (s.error) throw new Error(`pronóstico: ${s.error.message}`);
  if (c.error) throw new Error(`cuotas: ${c.error.message}`);
  const delAnio = (s.data ?? []).find((x) => x.anio === anio);
  const leido = delAnio ? esquemaSupuestos.safeParse(delAnio.datos) : null;
  return {
    listo: true,
    anios: (s.data ?? []).map((x) => x.anio),
    supuestos: leido?.success ? leido.data : null,
    cuotas: (c.data ?? []).map((x) => ({ ...x, amortizacion: numero(x.amortizacion), interes: numero(x.interes), seguro: numero(x.seguro), cuota: numero(x.cuota) })),
    actualizadoEn: delAnio?.actualizado_en ?? null,
  };
}

/** Lo pagado en el flujo menor de la empresa, por concepto y mes del año: concepto → 12 montos. */
export async function leerPagadoMenor(negocioId: number, anio: number, subcategorias: Map<number, string>): Promise<Record<string, number[]>> {
  const filas = await pagadoCacheado(await tokenDeSesion(), negocioId, anio);
  const r: Record<string, number[]> = {};
  for (const f of filas) {
    const concepto = subcategorias.get(f.subcategoria_id);
    if (!concepto) continue;
    (r[concepto] ??= Array<number>(12).fill(0))[f.mes - 1] += f.importe;
  }
  return r;
}
async function pagadoCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_PRONOSTICO, "movimientos");
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const cajas = await sb.from("fin_cuentas").select("id").eq("negocio_id", negocioId).eq("tipo", "caja_menor");
  const ids = (cajas.data ?? []).map((c) => c.id);
  if (!ids.length) return [];
  const { filas, error } = await todasLasPaginas<{ fecha: string; importe: string; subcategoria_id: number }>((d, h, c) =>
    sb.from("fin_movimientos").select("fecha, importe, subcategoria_id", conTotal(c))
      .eq("flujo", "menor").eq("tipo", "egreso").in("cuenta_id", ids).eq("anulado", false).neq("estado", "rechazado")
      .gte("fecha", `${anio}-01-01`).lte("fecha", `${anio}-12-31`).not("subcategoria_id", "is", null).order("id").range(d, h));
  if (error) throw new Error(`pagado: ${error.message}`);
  return filas.map((m) => ({ mes: Number(m.fecha.slice(5, 7)), importe: numero(m.importe), subcategoria_id: m.subcategoria_id as number }));
}

/** Lo real de SUNAT de la empresa (database/39 y 40): años con datos y, del año pedido, concepto → 12 montos. */
export async function leerReales(negocioId: number, anio: number): Promise<{ anios: number[]; reales: Record<string, number[]>; etiquetas: Record<string, string> }> {
  return realesCacheado(await tokenDeSesion(), negocioId, anio);
}
async function realesCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_PRONOSTICO);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const [a, d] = await Promise.all([
    sb.from("pro_reales").select("anio").eq("negocio_id", negocioId).in("concepto", ["ventas_con_igv", "servicios_total", "proveedores_total", "planilla_pagada"]).order("anio").limit(2000),
    todasLasPaginas<{ concepto: string; mes: number; importe: string; etiqueta: string | null }>((d, h, c) =>
      sb.from("pro_reales").select("concepto, mes, importe, etiqueta", conTotal(c)).eq("negocio_id", negocioId).eq("anio", anio).order("mes").order("concepto").range(d, h)),
  ]);
  if (faltaTabla(a.error) || faltaTabla(d.error)) return { anios: [], reales: {}, etiquetas: {} };
  if (a.error) throw new Error(`años SUNAT: ${a.error.message}`);
  if (d.error) throw new Error(`SUNAT: ${d.error.message}`);
  const reales: Record<string, number[]> = {};
  const etiquetas: Record<string, string> = {};
  for (const f of d.filas) {
    (reales[f.concepto] ??= Array<number>(12).fill(0))[f.mes - 1] += numero(f.importe);
    if (f.etiqueta) etiquetas[f.concepto] = f.etiqueta;
  }
  return { anios: [...new Set((a.data ?? []).map((x) => x.anio as number))], reales, etiquetas };
}

/**
 * Trabajadores en la planilla SUNAT por mes. Si el año aún no tiene planilla (año pronosticado),
 * se toma el último año que sí la tiene, mes por mes. null: no hay planilla cargada.
 */
export async function leerTrabajadores(negocioId: number, anio: number): Promise<{ anio: number; valores: number[] } | null> {
  return trabajadoresCacheado(await tokenDeSesion(), negocioId, anio);
}
async function trabajadoresCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_PRONOSTICO);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const ultimo = await sb.from("rh_planilla_sunat").select("anio").eq("negocio_id", negocioId).lte("anio", anio).order("anio", { ascending: false }).limit(1);
  if (faltaTabla(ultimo.error)) return null;
  if (ultimo.error) throw new Error(`planilla SUNAT: ${ultimo.error.message}`);
  if (!ultimo.data?.length) return null;
  const fuente = ultimo.data[0].anio as number;
  const { filas, error } = await todasLasPaginas<{ mes: number; trabajador: string }>((d, h, c) =>
    sb.from("rh_planilla_sunat").select("mes, trabajador", conTotal(c)).eq("negocio_id", negocioId).eq("anio", fuente).order("mes").order("orden").range(d, h));
  if (error) throw new Error(`planilla SUNAT: ${error.message}`);
  const porMes = Array.from({ length: 12 }, () => new Set<string>());
  for (const f of filas) porMes[Number(f.mes) - 1]?.add(String(f.trabajador).trim().toUpperCase());
  return { anio: fuente, valores: porMes.map((s) => s.size) };
}
