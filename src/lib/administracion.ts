/** Lecturas de administración (ventas del día y planillas), con caché por usuario como el resto del sistema. */
import { cacheLife, cacheTag } from "next/cache";
import { calcular, type FilaPlanilla } from "@/lib/planilla";
import { conTotal, todasLasPaginas } from "@/lib/paginas";
import { clienteConToken, tokenDeSesion } from "@/lib/supabase/token";
import { numero } from "@/lib/utils";

export const ETIQUETA_ADMINISTRACION = "administracion";
const VIDA = { stale: 30, revalidate: 120, expire: 900 };

export interface PuntoVenta { id: number; negocio_id: number; nombre: string; orden: number; activo: boolean }
export interface MesVentas {
  puntos: PuntoVenta[];
  /** fecha → punto → importe */
  ventas: Record<string, Record<number, number>>;
  /** punto → meta del mes */
  metas: Record<number, number>;
}

/** Sin el archivo 17 ejecutado, las tablas no existen. */
export const faltaTabla = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";

export async function leerMesVentas(negocioId: number, anio: number, mes: number): Promise<MesVentas | null> {
  return ventasCacheadas(await tokenDeSesion(), negocioId, anio, mes);
}
async function ventasCacheadas(token: string, negocioId: number, anio: number, mes: number): Promise<MesVentas | null> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION);
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  // Los puntos quitados siguen apareciendo en los meses donde tuvieron ventas
  const p = await sb.from("adm_puntos_venta").select("id, negocio_id, nombre, orden, activo").eq("negocio_id", negocioId).order("orden").order("id");
  if (p.error) {
    if (faltaTabla(p.error)) return null;
    throw new Error(`puntos de venta: ${p.error.message}`);
  }
  const ids = (p.data ?? []).map((x) => x.id);
  const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const hasta = new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
  const [v, m] = await Promise.all([
    sb.from("adm_ventas").select("punto_id, fecha, importe").in("punto_id", ids.length ? ids : [0]).gte("fecha", desde).lte("fecha", hasta),
    sb.from("adm_metas").select("punto_id, meta").in("punto_id", ids.length ? ids : [0]).eq("anio", anio).eq("mes", mes),
  ]);
  if (v.error) throw new Error(`ventas: ${v.error.message}`);
  const ventas: MesVentas["ventas"] = {};
  for (const x of v.data ?? []) (ventas[x.fecha] ??= {})[x.punto_id] = numero(x.importe);
  const conVentas = new Set((v.data ?? []).map((x) => x.punto_id));
  const puntos = (p.data ?? []).filter((x) => x.activo || conVentas.has(x.id)) as PuntoVenta[];
  return { puntos, ventas, metas: Object.fromEntries((m.data ?? []).map((x) => [x.punto_id, numero(x.meta)])) };
}

const COLUMNAS_PLANILLA =
  "id, orden, area, tipo_pago, cargo, colaborador, horario, dia_descanso, sueldo_mensual, horas_dia, pago_fijo, dias_trabajados, dias_descanso, feriados, vacaciones, cumpleanos, otros, adelanto, buena_salud, inventario, desc_planilla, faltas, tardanza_min, factor_tardanza, otros_desc";
const NUMEROS = ["sueldo_mensual", "horas_dia", "dias_trabajados", "dias_descanso", "feriados", "vacaciones", "cumpleanos", "otros", "adelanto", "buena_salud", "inventario", "desc_planilla", "faltas", "tardanza_min", "factor_tardanza", "otros_desc"] as const;

export async function leerPlanilla(negocioId: number, anio: number, mes: number): Promise<FilaPlanilla[] | null> {
  return planillaCacheada(await tokenDeSesion(), negocioId, anio, mes);
}
async function planillaCacheada(token: string, negocioId: number, anio: number, mes: number): Promise<FilaPlanilla[] | null> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION);
  cacheLife(VIDA);
  const { data, error } = await clienteConToken(token).from("adm_planilla").select(COLUMNAS_PLANILLA)
    .eq("negocio_id", negocioId).eq("anio", anio).eq("mes", mes).order("orden").order("id");
  if (error) {
    if (faltaTabla(error)) return null;
    throw new Error(`planilla: ${error.message}`);
  }
  return (data ?? []).map((f) => {
    const fila = { ...f, pago_fijo: f.pago_fijo === null ? null : numero(f.pago_fijo) } as Record<string, unknown>;
    for (const k of NUMEROS) fila[k] = numero(f[k]);
    return fila as unknown as FilaPlanilla;
  });
}

/** Cargos y nombres de los últimos 12 meses de la empresa, por planilla: para sugerirlos al escribir. */
export interface Personal { area: FilaPlanilla["area"]; cargo: string; colaborador: string }
export async function leerPersonal(negocioId: number, anio: number, mes: number): Promise<Personal[]> {
  return personalCacheado(await tokenDeSesion(), negocioId, anio, mes);
}
async function personalCacheado(token: string, negocioId: number, anio: number, mes: number): Promise<Personal[]> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION);
  cacheLife(VIDA);
  const desde = (anio - 1) * 100 + mes;
  const { data, error } = await clienteConToken(token).from("adm_planilla").select("area, cargo, colaborador, anio, mes")
    .eq("negocio_id", negocioId).gte("anio", anio - 1).lte("anio", anio).neq("colaborador", "")
    .order("anio", { ascending: false }).order("mes", { ascending: false });
  if (error) return [];
  const vistos = new Set<string>();
  const lista: Personal[] = [];
  for (const f of data ?? []) {
    if (f.anio * 100 + f.mes < desde || f.anio * 100 + f.mes > anio * 100 + mes) continue;
    const k = `${f.area}|${f.cargo}|${f.colaborador}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    lista.push({ area: f.area, cargo: f.cargo, colaborador: f.colaborador });
  }
  return lista;
}

// ---------------------------------------------------------------------
// Historial de correcciones de meses cerrados (database/23)
// ---------------------------------------------------------------------
export interface CorreccionAdm {
  id: number;
  negocio_id: number;
  hoja: "ventas" | "metas" | "planilla" | "clientes";
  anio: number;
  mes: number;
  fila: string;
  campo: string;
  antes: string | null;
  despues: string | null;
  usuario_id: string;
  fecha: string;
}

/** Nombre de cada dato como en la hoja. */
export const NOMBRE_CAMPO: Record<string, string> = {
  importe: "Venta del día", meta: "Meta mensual", colaborador: "Colaborador", area: "Área", tipo_pago: "Tipo de pago", cargo: "Cargo",
  horario: "Horario", dia_descanso: "Día de descanso", sueldo_mensual: "Sueldo mensual", horas_dia: "Horas por día", pago_fijo: "Pago fijo",
  dias_trabajados: "Días trabajados", dias_descanso: "Días de descanso", feriados: "Feriados", vacaciones: "Vacaciones", cumpleanos: "Cumpleaños",
  otros: "Otros", adelanto: "Adelanto", buena_salud: "Buena salud", inventario: "Inventario", desc_planilla: "Desc. planilla", faltas: "Faltas",
  tardanza_min: "Tardanza (min)", factor_tardanza: "Factor tardanza", otros_desc: "Otros descuentos", clientes: "Clientes",
};

export async function leerCorrecciones(limite = 300): Promise<CorreccionAdm[]> {
  return correccionesCacheadas(await tokenDeSesion(), limite);
}
async function correccionesCacheadas(token: string, limite: number): Promise<CorreccionAdm[]> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION);
  cacheLife(VIDA);
  const { data, error } = await clienteConToken(token).from("adm_correcciones")
    .select("id, negocio_id, hoja, anio, mes, fila, campo, antes, despues, usuario_id, fecha")
    .order("id", { ascending: false }).limit(limite);
  // Sin el archivo 23 ejecutado, simplemente no hay historial
  if (error) {
    if (!faltaTabla(error)) console.error("[administracion] historial:", error.message);
    return [];
  }
  return (data ?? []) as CorreccionAdm[];
}

// ---------------------------------------------------------------------
// Cuadre para gerencia: lo registrado por administración contra los flujos
// ---------------------------------------------------------------------
export interface MesCuadre {
  mes: number;
  /** Lo que administración registra (ventas del mes o planilla a pagar). */
  registrado: number;
  /** Lo que está en el flujo (ingresos por ventas o egresos de planilla). */
  flujo: number;
}

/**
 * Ventas: suma de ventas del día del año contra los ingresos de la categoría «Ventas» del flujo mayor.
 * Planilla: neto a pagar de cada mes contra los egresos de «PLANILLA» del flujo menor.
 * Solo soles; sin anulados ni rechazados.
 */
export async function leerCuadre(que: "ventas" | "planilla", negocioId: number, anio: number, subcategorias: number[], cuentasSoles: number[]): Promise<MesCuadre[] | null> {
  return cuadreCacheado(await tokenDeSesion(), que, negocioId, anio, subcategorias, cuentasSoles);
}
async function cuadreCacheado(token: string, que: "ventas" | "planilla", negocioId: number, anio: number, subcategorias: number[], cuentasSoles: number[]): Promise<MesCuadre[] | null> {
  "use cache";
  cacheTag(ETIQUETA_ADMINISTRACION, "movimientos");
  cacheLife(VIDA);
  const sb = clienteConToken(token);
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;
  const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, registrado: 0, flujo: 0 }));

  if (que === "ventas") {
    const puntos = await sb.from("adm_puntos_venta").select("id").eq("negocio_id", negocioId);
    if (puntos.error) return faltaTabla(puntos.error) ? null : Promise.reject(new Error(puntos.error.message));
    const ids = puntos.data.map((p) => p.id);
    const v = ids.length
      ? await todasLasPaginas<{ fecha: string; importe: string }>((d, h, c) =>
        sb.from("adm_ventas").select("fecha, importe", conTotal(c)).in("punto_id", ids).gte("fecha", desde).lte("fecha", hasta).order("fecha").order("punto_id").range(d, h))
      : { filas: [], error: null };
    if (v.error) throw new Error(`cuadre ventas: ${v.error.message}`);
    for (const x of v.filas) meses[Number(x.fecha.slice(5, 7)) - 1].registrado += numero(x.importe);
  } else {
    // Por partes: la base entrega a lo más 1000 filas por consulta y un año de planilla tiene más
    const { filas: todas, error } = await todasLasPaginas<Record<string, unknown>>((d, h, c) =>
      sb.from("adm_planilla").select(COLUMNAS_PLANILLA + ", mes", conTotal(c)).eq("negocio_id", negocioId).eq("anio", anio).order("id").range(d, h));
    if (error) return faltaTabla(error) ? null : Promise.reject(new Error(error.message));
    for (const f of todas) {
      const fila = { ...f, pago_fijo: f.pago_fijo === null ? null : numero(f.pago_fijo as string) } as Record<string, unknown>;
      for (const k of NUMEROS) fila[k] = numero(f[k] as string);
      meses[Number(f.mes) - 1].registrado += calcular(fila as unknown as FilaPlanilla).neto;
    }
  }

  if (subcategorias.length && cuentasSoles.length) {
    const m = await todasLasPaginas<{ fecha: string; importe: string }>((d, h, c) =>
      sb.from("fin_movimientos").select("fecha, importe", conTotal(c))
        .eq("negocio_id", negocioId).in("subcategoria_id", subcategorias).in("cuenta_id", cuentasSoles)
        .eq("anulado", false).neq("estado", "rechazado").gte("fecha", desde).lte("fecha", hasta).order("id").range(d, h));
    if (m.error) throw new Error(`cuadre flujo: ${m.error.message}`);
    for (const x of m.filas) meses[Number(x.fecha.slice(5, 7)) - 1].flujo += numero(x.importe);
  }
  return meses.map((x) => ({ ...x, registrado: Math.round(x.registrado * 100) / 100, flujo: Math.round(x.flujo * 100) / 100 }));
}
