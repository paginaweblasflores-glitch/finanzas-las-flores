/**
 * Lectura del detalle histórico (database/47): entregas a proveedores, facturas y liquidaciones de compra,
 * planilla declarada a SUNAT, vacaciones y ventas por año. Solo lectura, con RLS por empresa.
 */
import { cacheLife, cacheTag } from "next/cache";
import { conTotal, todasLasPaginas } from "@/lib/paginas";
import { clienteConToken, tokenDeSesion } from "@/lib/supabase/token";
import { numero } from "@/lib/utils";

export const ETIQUETA_HISTORICOS = "historicos";
const VIDA = { stale: 300, revalidate: 900, expire: 3600 };
const faltaTabla = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";
const num = (v: unknown) => (v == null ? null : numero(v));

export interface Entrega { fecha: string; grupo: string; proveedor: string; producto: string; cantidad: number | null; precio: number | null; importe: number }
export interface Factura {
  mes: number; tipo: "factura" | "liquidacion"; fecha: string | null; proveedor: string; ruc: string; documento: string; articulo: string;
  cantidad: number | null; total: number; subtotal: number | null; igv: number | null; percepcion: number | null; exonerado: number | null; retencion: number | null; observacion: string;
}
export interface FilaPlanillaSunat {
  mes: number; trabajador: string; sueldo: number | null; essalud: number | null; onp: number | null; afp: number | null; renta_quinta: number | null;
  seguro: number | null; vac_truncas: number | null; pago_total: number | null; fecha_ingreso: string | null; baja: string;
}
export interface Vacacion { trabajador: string; fecha_ingreso: string | null; vacaciones: string | null; estado: string }
export interface VentaResumen { anio: number; mes: number; ventas: number | null; clientes: number | null }

/** Todas las filas de una consulta (Supabase devuelve como máximo mil por vez; las páginas van a la vez). */
async function todas<T>(consulta: (desde: number, hasta: number, contar: boolean) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null; count?: number | null }>): Promise<T[] | null> {
  const { filas, error } = await todasLasPaginas<T>(consulta);
  if (error) {
    if (faltaTabla(error)) return null;
    throw new Error(error.message);
  }
  return filas;
}

/** Años con algún dato de esta empresa (de las compras, entregas y planilla SUNAT). */
export async function leerAniosHistoricos(negocioId: number): Promise<number[]> {
  return aniosCacheado(await tokenDeSesion(), negocioId);
}
async function aniosCacheado(token: string, negocioId: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const [f, p, e] = await Promise.all([
    sb.from("com_facturas").select("anio").eq("negocio_id", negocioId).order("anio", { ascending: false }).limit(1),
    sb.from("rh_planilla_sunat").select("anio").eq("negocio_id", negocioId).order("anio").limit(1),
    sb.from("com_entregas").select("fecha").eq("negocio_id", negocioId).order("fecha").limit(1),
  ]);
  if (faltaTabla(f.error)) return [];
  const extremos = [f.data?.[0]?.anio, p.data?.[0]?.anio, e.data?.[0] ? Number(String(e.data[0].fecha).slice(0, 4)) : null]
    .filter((x): x is number => typeof x === "number");
  if (!extremos.length) return [];
  const desde = Math.min(...extremos);
  const hasta = Math.max(...extremos);
  return Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i);
}

export async function leerEntregas(negocioId: number, anio: number): Promise<Entrega[] | null> {
  return entregasCacheado(await tokenDeSesion(), negocioId, anio);
}
async function entregasCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const filas = await todas<Record<string, unknown>>((d, h, c) =>
    sb.from("com_entregas").select("fecha, grupo, proveedor, producto, cantidad, precio, importe", conTotal(c)).eq("negocio_id", negocioId)
      .gte("fecha", `${anio}-01-01`).lte("fecha", `${anio}-12-31`).order("fecha").order("id").range(d, h));
  return filas?.map((f) => ({
    fecha: String(f.fecha), grupo: String(f.grupo), proveedor: String(f.proveedor ?? ""), producto: String(f.producto ?? ""),
    cantidad: num(f.cantidad), precio: num(f.precio), importe: numero(f.importe),
  })) ?? null;
}

export async function leerFacturas(negocioId: number, anio: number): Promise<Factura[] | null> {
  return facturasCacheado(await tokenDeSesion(), negocioId, anio);
}
async function facturasCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const filas = await todas<Record<string, unknown>>((d, h, c) =>
    sb.from("com_facturas").select("mes, tipo, fecha, proveedor, ruc, documento, articulo, cantidad, total, subtotal, igv, percepcion, exonerado, retencion, observacion", conTotal(c))
      .eq("negocio_id", negocioId).eq("anio", anio).order("mes").order("id").range(d, h));
  return filas?.map((f) => ({
    mes: Number(f.mes), tipo: f.tipo as Factura["tipo"], fecha: (f.fecha as string | null) ?? null, proveedor: String(f.proveedor ?? ""), ruc: String(f.ruc ?? ""),
    documento: String(f.documento ?? ""), articulo: String(f.articulo ?? ""), cantidad: num(f.cantidad), total: numero(f.total), subtotal: num(f.subtotal),
    igv: num(f.igv), percepcion: num(f.percepcion), exonerado: num(f.exonerado), retencion: num(f.retencion), observacion: String(f.observacion ?? ""),
  })) ?? null;
}

export async function leerPlanillaSunat(negocioId: number, anio: number): Promise<FilaPlanillaSunat[] | null> {
  return planillaCacheado(await tokenDeSesion(), negocioId, anio);
}
async function planillaCacheado(token: string, negocioId: number, anio: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const filas = await todas<Record<string, unknown>>((d, h, c) =>
    sb.from("rh_planilla_sunat").select("mes, trabajador, sueldo, essalud, onp, afp, renta_quinta, seguro, vac_truncas, pago_total, fecha_ingreso, baja", conTotal(c))
      .eq("negocio_id", negocioId).eq("anio", anio).order("mes").order("orden").range(d, h));
  return filas?.map((f) => ({
    mes: Number(f.mes), trabajador: String(f.trabajador), sueldo: num(f.sueldo), essalud: num(f.essalud), onp: num(f.onp), afp: num(f.afp),
    renta_quinta: num(f.renta_quinta), seguro: num(f.seguro), vac_truncas: num(f.vac_truncas), pago_total: num(f.pago_total),
    fecha_ingreso: (f.fecha_ingreso as string | null) ?? null, baja: String(f.baja ?? ""),
  })) ?? null;
}

export async function leerVacaciones(negocioId: number): Promise<Vacacion[] | null> {
  return vacacionesCacheado(await tokenDeSesion(), negocioId);
}
async function vacacionesCacheado(token: string, negocioId: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const r = await clienteConToken(token).from("rh_vacaciones").select("trabajador, fecha_ingreso, vacaciones, estado").eq("negocio_id", negocioId).order("orden");
  if (faltaTabla(r.error)) return null;
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as Vacacion[];
}

export async function leerVentasResumen(negocioId: number): Promise<{ ventas: VentaResumen[]; objetivos: string[] } | null> {
  return ventasCacheado(await tokenDeSesion(), negocioId);
}
async function ventasCacheado(token: string, negocioId: number) {
  "use cache";
  cacheTag(ETIQUETA_HISTORICOS);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const [v, o] = await Promise.all([
    sb.from("adm_ventas_resumen").select("anio, mes, ventas, clientes").eq("negocio_id", negocioId).order("anio").order("mes"),
    sb.from("adm_objetivos").select("texto").eq("negocio_id", negocioId).order("orden"),
  ]);
  if (faltaTabla(v.error)) return null;
  if (v.error) throw new Error(v.error.message);
  if (o.error) throw new Error(o.error.message);
  return {
    ventas: (v.data ?? []).map((f) => ({ anio: f.anio, mes: f.mes, ventas: num(f.ventas), clientes: f.clientes })),
    objetivos: (o.data ?? []).map((f) => f.texto as string),
  };
}
