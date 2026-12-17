/**
 * Lectura de datos con caché real en el servidor (entre peticiones).
 *
 * - Cada función pública obtiene el token de la sesión y llama a su versión
 *   cacheada con "use cache". El token forma parte de la llave: cada usuario
 *   tiene sus propias entradas y Supabase aplica RLS con ese token.
 * - Catálogo (casi no cambia): 5 minutos. Movimientos y reportes: hasta 2 min.
 * - Regla de oro: toda Server Action que guarda llama a updateTag(...) con su
 *   etiqueta, así quien guarda ve su cambio al instante (y los demás también).
 */
import { cacheLife, cacheTag } from "next/cache";
import { clienteConToken, tokenDeSesion } from "@/lib/supabase/token";
import type { Cierre } from "@/lib/cierres";
import { numero } from "@/lib/utils";
import type {
  Acceso, Catalogos, Categoria, Cuenta, FilaPyg, Flujo, LineaPyg, Movimiento, Negocio,
  Parametro, Perfil, SaldoCuenta, Subcategoria,
} from "@/lib/tipos";

export const ETIQUETAS = {
  catalogos: "catalogos",
  movimientos: "movimientos",
  accesos: "accesos",
  notificaciones: "notificaciones",
} as const;

/** stale: lo que el navegador reutiliza sin preguntar; revalidate/expire: servidor. */
const VIDA_CATALOGO = { stale: 60, revalidate: 300, expire: 3600 };
const VIDA_DATOS = { stale: 30, revalidate: 120, expire: 900 };

/** La función SQL aún no existe (falta ejecutar un archivo de database/). */
const faltaFuncion = (e: { code?: string } | null) => e?.code === "PGRST202" || e?.code === "42883";

// ---------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------
export async function leerPerfil(id: string): Promise<Perfil | null> {
  return perfilCacheado(await tokenDeSesion(), id);
}
async function perfilCacheado(token: string, id: string): Promise<Perfil | null> {
  "use cache";
  cacheTag(ETIQUETAS.catalogos);
  cacheLife(VIDA_CATALOGO);
  const { data, error } = await clienteConToken(token)
    .from("org_perfiles")
    .select("id, usuario, nombre, cargo, rol, negocio_id")
    .eq("id", id)
    .eq("activo", true)
    .maybeSingle();
  if (error) console.error("[cache] perfil:", error.message);
  return (data as Perfil | null) ?? null;
}

// ---------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------
export async function leerCatalogos(): Promise<Catalogos> {
  return catalogosCacheado(await tokenDeSesion());
}
async function catalogosCacheado(token: string): Promise<Catalogos> {
  "use cache";
  cacheTag(ETIQUETAS.catalogos);
  cacheLife(VIDA_CATALOGO);

  const sb = clienteConToken(token);
  const [neg, ctas, cats, subs, lineas, params, perfiles] = await Promise.all([
    sb.from("org_negocios").select("*").order("orden"),
    sb.from("fin_cuentas").select("*").order("orden"),
    sb.from("fin_categorias").select("*").order("orden"),
    sb.from("fin_subcategorias").select("*").order("orden"),
    sb.from("fin_lineas_pyg").select("*").order("orden"),
    sb.from("fin_parametros").select("*").order("grupo").order("orden"),
    sb.from("org_perfiles").select("id, usuario, nombre, cargo, rol, negocio_id").order("orden"),
  ]);

  const subcategorias = ((subs.data ?? []) as Subcategoria[]);
  const categorias: Categoria[] = ((cats.data ?? []) as Omit<Categoria, "subcategorias">[]).map((c) => ({
    ...c,
    subcategorias: subcategorias.filter((s) => s.categoria_id === c.id),
  }));
  const listaParametros = ((params.data ?? []) as Parametro[]).map((p) => ({ ...p, valor: numero(p.valor) }));

  return {
    negocios: (neg.data ?? []) as Negocio[],
    cuentas: ((ctas.data ?? []) as Cuenta[]).map((c) => ({ ...c, saldo_inicial: numero(c.saldo_inicial) })),
    categorias,
    lineas: (lineas.data ?? []) as LineaPyg[],
    parametros: Object.fromEntries(listaParametros.map((p) => [p.clave, p.valor])),
    listaParametros,
    perfiles: (perfiles.data ?? []) as Perfil[],
  };
}

// ---------------------------------------------------------------------
// Saldos y movimientos
// ---------------------------------------------------------------------
export async function leerSaldos(): Promise<SaldoCuenta[]> {
  return saldosCacheado(await tokenDeSesion());
}
async function saldosCacheado(token: string): Promise<SaldoCuenta[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos, ETIQUETAS.catalogos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token).from("fin_v_saldos").select("cuenta_id, saldo, en_transito");
  return (data ?? []).map((s) => ({
    cuenta_id: s.cuenta_id,
    saldo: numero(s.saldo),
    en_transito: numero(s.en_transito),
  }));
}

export interface FiltroMovimientos {
  flujo?: Flujo;
  desde: string;
  hasta: string;
  negocioId?: number | null;
  cuentaId?: number | null;
  tipo?: string | null;
  categoriaId?: number | null;
  texto?: string | null;
}

/** Solo las columnas que usan las tablas y tarjetas (no select("*")). */
const COLUMNAS_MOV =
  "id, fecha, flujo, tipo, estado, importe, negocio_id, cuenta_id, cuenta_destino_id, subcategoria_id, " +
  "medio_pago, descripcion, responsable, comprobante, origen_id, anulado, anulado_motivo, nota_estado, creado_por, creado_en";

export async function leerMovimientos(f: FiltroMovimientos): Promise<Movimiento[]> {
  return movimientosCacheado(await tokenDeSesion(), f);
}
async function movimientosCacheado(token: string, f: FiltroMovimientos): Promise<Movimiento[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);

  const sb = clienteConToken(token);
  const filtrar = async (pagina: number) => {
  let q = sb
    .from("fin_movimientos")
    .select(COLUMNAS_MOV)
    .gte("fecha", f.desde)
    .lte("fecha", f.hasta)
    .order("fecha", { ascending: false })
    .order("id", { ascending: false })
    .range(pagina * 1000, pagina * 1000 + 999);

  if (f.flujo) {
    // Una caja menor también ve las entregas que le llegan del flujo mayor
    q = f.flujo === "menor" && f.cuentaId
      ? q.or(`flujo.eq.menor,cuenta_destino_id.eq.${f.cuentaId}`)
      : q.eq("flujo", f.flujo);
  }
  if (f.negocioId) q = q.eq("negocio_id", f.negocioId);
  if (f.cuentaId) q = q.or(`cuenta_id.eq.${f.cuentaId},cuenta_destino_id.eq.${f.cuentaId}`);
  if (f.tipo) q = q.eq("tipo", f.tipo);
  if (f.texto) {
    const t = f.texto.replace(/[%,()]/g, " ").trim();
    if (t) q = q.or(`descripcion.ilike.%${t}%,responsable.ilike.%${t}%,comprobante.ilike.%${t}%`);
  }
  if (f.categoriaId) {
    // Filtrar en la base (no en memoria): detalles del concepto elegido
    const cat = (await catalogosCacheado(token)).categorias.find((c) => c.id === f.categoriaId);
    const ids = cat?.subcategorias.map((s) => s.id) ?? [];
    q = q.in("subcategoria_id", ids.length ? ids : [-1]);
  }

  return q;
  };

  // La base entrega como máximo 1000 filas por respuesta: un mes del flujo mayor puede tener más
  const filas: Movimiento[] = [];
  for (let pagina = 0; pagina < 20; pagina++) {
    const { data, error } = await filtrar(pagina);
    if (error) throw new Error(`movimientos: ${error.message}`);
    filas.push(...((data ?? []) as unknown as Movimiento[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  return filas.map((m) => ({ ...m, importe: numero(m.importe) }));
}

/**
 * Saldo de cada cuenta ANTES de una fecha (para el saldo acumulado tipo Excel).
 * null si aún no se ejecutó database/09_saldo_acumulado.sql.
 */
export async function leerSaldosAl(fecha: string): Promise<Record<number, number> | null> {
  return saldosAlCacheado(await tokenDeSesion(), fecha);
}
async function saldosAlCacheado(token: string, fecha: string): Promise<Record<number, number> | null> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos, ETIQUETAS.catalogos);
  cacheLife(VIDA_DATOS);
  const { data, error } = await clienteConToken(token).rpc("fin_saldo_al", { p_fecha: fecha });
  if (error) {
    if (!faltaFuncion(error)) console.error("[cache] saldo al:", error.message);
    return null;
  }
  return Object.fromEntries((data ?? []).map((s: { cuenta_id: number; saldo: unknown }) => [s.cuenta_id, numero(s.saldo)]));
}

/**
 * Notificaciones que el usuario ya abrió (no se vuelven a mostrar).
 * Vacío si aún no se ejecutó database/10_notificaciones_vistas.sql.
 */
export async function leerNotificacionesVistas(): Promise<string[]> {
  return vistasCacheadas(await tokenDeSesion());
}
async function vistasCacheadas(token: string): Promise<string[]> {
  "use cache";
  cacheTag(ETIQUETAS.notificaciones);
  cacheLife(VIDA_DATOS);
  const { data, error } = await clienteConToken(token).from("org_notificaciones_vistas").select("clave");
  if (error) {
    if (error.code !== "42P01" && error.code !== "PGRST205") console.error("[cache] notificaciones vistas:", error.message);
    return [];
  }
  return (data ?? []).map((f) => f.clave as string);
}

/** Entregas del flujo mayor que esperan confirmación de la caja menor. */
export async function leerEntregasPendientes(): Promise<Movimiento[]> {
  return pendientesCacheado(await tokenDeSesion());
}
async function pendientesCacheado(token: string): Promise<Movimiento[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token)
    .from("fin_movimientos")
    .select(COLUMNAS_MOV)
    .eq("tipo", "transferencia")
    .eq("estado", "pendiente")
    .eq("anulado", false)
    .order("fecha");
  return ((data ?? []) as unknown as Movimiento[]).map((m) => ({ ...m, importe: numero(m.importe) }));
}

// ---------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------
export async function leerPyg(desde: number, hasta: number, negocioId: number | null): Promise<FilaPyg[]> {
  return pygCacheado(await tokenDeSesion(), desde, hasta, negocioId);
}
async function pygCacheado(token: string, desde: number, hasta: number, negocioId: number | null): Promise<FilaPyg[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token).rpc("fin_pyg", { p_desde: desde, p_hasta: hasta, p_negocio: negocioId });
  return ((data ?? []) as FilaPyg[]).map((f) => ({ ...f, importe: numero(f.importe) }));
}

export interface FilaDetallePyg {
  mes: number;
  flujo: Flujo;
  categoria: string;
  subcategoria: string;
  importe: number;
}

export async function leerDetallePyg(anio: number, negocioId: number | null): Promise<Record<string, FilaDetallePyg[]>> {
  return detallePygCacheado(await tokenDeSesion(), anio, negocioId);
}
async function detallePygCacheado(token: string, anio: number, negocioId: number | null): Promise<Record<string, FilaDetallePyg[]>> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const sb = clienteConToken(token);

  // Una sola consulta para todas las líneas del año (archivo 07)
  const { data, error } = await sb.rpc("fin_pyg_detalle_anio", { p_anio: anio, p_negocio: negocioId });
  if (!faltaFuncion(error)) {
    if (error) console.error("[cache] reporte anual:", error.message);
    const porLinea: Record<string, FilaDetallePyg[]> = {};
    for (const f of (data ?? []) as (FilaDetallePyg & { linea: string })[]) {
      (porLinea[f.linea] ??= []).push({ mes: f.mes, flujo: f.flujo, categoria: f.categoria, subcategoria: f.subcategoria, importe: numero(f.importe) });
    }
    return porLinea;
  }

  // Respaldo si aún no se ejecutó el archivo 07: una consulta por línea
  console.warn("[cache] falta fin_pyg_detalle_anio (database/07): se usa el respaldo lento");
  const { lineas } = await catalogosCacheado(token);
  const resultados = await Promise.all(
    lineas
      .filter((l) => l.grupo !== "fuera")
      .map((l) => sb.rpc("fin_pyg_detalle", { p_anio: anio, p_linea: l.codigo, p_negocio: negocioId })
        .then((r) => [l.codigo, ((r.data ?? []) as FilaDetallePyg[]).map((f) => ({ ...f, importe: numero(f.importe) }))] as const)),
  );
  return Object.fromEntries(resultados);
}

export interface FilaConcepto {
  tipo: "ingreso" | "egreso";
  categoria: string;
  subcategoria: string;
  importe: number;
  cantidad: number;
}

export async function leerResumenConceptos(
  desde: string, hasta: string, flujo: Flujo | null, negocioId: number | null,
): Promise<FilaConcepto[]> {
  return resumenCacheado(await tokenDeSesion(), desde, hasta, flujo, negocioId);
}
async function resumenCacheado(
  token: string, desde: string, hasta: string, flujo: Flujo | null, negocioId: number | null,
): Promise<FilaConcepto[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token).rpc("fin_resumen_conceptos", {
    p_desde: desde, p_hasta: hasta, p_flujo: flujo, p_negocio: negocioId,
  });
  return ((data ?? []) as FilaConcepto[]).map((f) => ({ ...f, importe: numero(f.importe), cantidad: numero(f.cantidad) }));
}

/** Resumen por concepto de los 12 meses de un año (índice 0 = enero). */
export async function leerResumenAnual(anio: number, flujo: Flujo | null, negocioId: number | null): Promise<FilaConcepto[][]> {
  return resumenAnualCacheado(await tokenDeSesion(), anio, flujo, negocioId);
}
async function resumenAnualCacheado(token: string, anio: number, flujo: Flujo | null, negocioId: number | null): Promise<FilaConcepto[][]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const sb = clienteConToken(token);
  const meses: FilaConcepto[][] = Array.from({ length: 12 }, () => []);

  // Una sola consulta agrupada por mes (archivo 07)
  const { data, error } = await sb.rpc("fin_resumen_mensual", { p_anio: anio, p_flujo: flujo, p_negocio: negocioId });
  if (!faltaFuncion(error)) {
    if (error) console.error("[cache] reporte anual:", error.message);
    for (const f of (data ?? []) as (FilaConcepto & { mes: number })[]) {
      meses[f.mes - 1]?.push({ tipo: f.tipo, categoria: f.categoria, subcategoria: f.subcategoria, importe: numero(f.importe), cantidad: numero(f.cantidad) });
    }
    return meses;
  }

  // Respaldo si aún no se ejecutó el archivo 07: una consulta por mes
  console.warn("[cache] falta fin_resumen_mensual (database/07): se usa el respaldo lento");
  return Promise.all(
    meses.map((_, i) => {
      const mes = String(i + 1).padStart(2, "0");
      const fin = new Date(Date.UTC(anio, i + 1, 0)).getUTCDate();
      return resumenCacheado(token, `${anio}-${mes}-01`, `${anio}-${mes}-${fin}`, flujo, negocioId);
    }),
  );
}

/** Dato de la tabla dinámica: cuánto movió un concepto en una cuenta (+ entra, − sale). */
export interface FilaCubo {
  dia: string;
  negocio: number;
  cuenta: number;
  concepto: string;
  detalle1: string;
  detalle2: string;
  importe: number;
  cantidad: number;
  /** Pasa de una cuenta propia a otra (solo se marca en la vista de gerencia). */
  traslado?: boolean;
}

export async function leerCubo(desde: string, hasta: string, flujo: Flujo, porMes: boolean): Promise<FilaCubo[]> {
  return cuboCacheado(await tokenDeSesion(), desde, hasta, flujo, porMes);
}
async function cuboCacheado(token: string, desde: string, hasta: string, flujo: Flujo, porMes: boolean): Promise<FilaCubo[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const { data, error } = await clienteConToken(token).rpc("fin_cubo", { p_desde: desde, p_hasta: hasta, p_flujo: flujo, p_por_mes: porMes });
  if (error) throw new Error(`tabla dinámica: ${error.message}`);
  return ((data ?? []) as [string, number, number, string, string, string | null, unknown, unknown][]).map(
    ([dia, negocio, cuenta, concepto, detalle1, detalle2, importe, cantidad]) => ({
      dia, negocio, cuenta, concepto, detalle1, detalle2: detalle2 ?? "", importe: numero(importe), cantidad: numero(cantidad),
    }),
  );
}

export interface PuntoSerie {
  fecha: string;
  ingresos: number;
  egresos: number;
}

export async function leerSerieDiaria(
  desde: string, hasta: string, flujo: Flujo | null, negocioId: number | null,
): Promise<PuntoSerie[]> {
  return serieCacheada(await tokenDeSesion(), desde, hasta, flujo, negocioId);
}
async function serieCacheada(
  token: string, desde: string, hasta: string, flujo: Flujo | null, negocioId: number | null,
): Promise<PuntoSerie[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token).rpc("fin_serie_diaria", {
    p_desde: desde, p_hasta: hasta, p_flujo: flujo, p_negocio: negocioId,
  });
  return ((data ?? []) as PuntoSerie[]).map((p) => ({ ...p, ingresos: numero(p.ingresos), egresos: numero(p.egresos) }));
}

// ---------------------------------------------------------------------
// Seguridad y configuración
// ---------------------------------------------------------------------
export async function leerAccesos(limite = 100): Promise<Acceso[]> {
  return accesosCacheado(await tokenDeSesion(), limite);
}
async function accesosCacheado(token: string, limite: number): Promise<Acceso[]> {
  "use cache";
  cacheTag(ETIQUETAS.accesos);
  cacheLife(VIDA_DATOS);
  const { data } = await clienteConToken(token)
    .from("seg_accesos")
    .select("id, usuario_id, fecha, ip, navegador, sistema, dispositivo, nuevo_dispositivo, visto")
    .order("fecha", { ascending: false })
    .limit(limite);
  return (data ?? []) as Acceso[];
}

/** Corrección o anulación de una fila ya registrada, con lo que había antes y después. */
export interface Cambio {
  id: number;
  movimiento_id: number;
  accion: "correccion" | "anulacion";
  fecha: string;
  usuario_id: string;
  antes: Movimiento;
  despues: Movimiento;
}

export async function leerCambios(limite = 200): Promise<Cambio[]> {
  return cambiosCacheado(await tokenDeSesion(), limite);
}
async function cambiosCacheado(token: string, limite: number): Promise<Cambio[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  // Solo filas principales: lo que depende de ellas (comisiones) se rehace junto con la corrección
  const { data, error } = await clienteConToken(token)
    .from("fin_auditoria")
    .select("id, movimiento_id, fecha, usuario_id, antes, despues")
    .eq("accion", "update")
    .is("despues->>origen_id", null)
    .not("usuario_id", "is", null)
    .order("id", { ascending: false })
    .limit(limite);
  if (error) console.error("[cache] historial:", error.message);
  type Fila = Omit<Cambio, "accion">;
  return ((data ?? []) as unknown as Fila[])
    .map((c): Cambio => ({
      ...c, accion: !c.antes.anulado && c.despues.anulado ? "anulacion" : "correccion",
      antes: { ...c.antes, importe: numero(c.antes.importe) }, despues: { ...c.despues, importe: numero(c.despues.importe) },
    }))
    // Confirmar o rechazar una entrega no es una corrección
    .filter((c) => c.accion === "anulacion" || c.antes.estado === c.despues.estado || c.antes.importe !== c.despues.importe);
}

export interface EstadoClaveCorreccion {
  /** Sigue con la clave de prueba inicial. */
  por_defecto: boolean;
  /** Gerencia: la configuración está abierta hasta esta hora. */
  configuracion_hasta: string | null;
}
/** Sin caché: la apertura de la configuración vence a los 15 minutos. */
export async function leerEstadoClave(): Promise<EstadoClaveCorreccion | null> {
  const { data, error } = await clienteConToken(await tokenDeSesion()).rpc("seg_estado_clave");
  if (error && !faltaFuncion(error)) console.error("[cache] estado de la clave:", error.message);
  return (data as EstadoClaveCorreccion | null) ?? null;
}

/** Meses cerrados de cada ámbito (flujo mayor, cada caja menor, la administración de cada empresa). */
export async function leerCierres(): Promise<Cierre[]> {
  return cierresCacheado(await tokenDeSesion());
}
async function cierresCacheado(token: string): Promise<Cierre[]> {
  "use cache";
  cacheTag(ETIQUETAS.catalogos);
  cacheLife(VIDA_CATALOGO);
  const { data } = await clienteConToken(token)
    .from("cie_cierres")
    .select("ambito, ref_id, anio, mes, cerrado_por, cerrado_en")
    .order("anio", { ascending: false })
    .order("mes", { ascending: false });
  return (data as Cierre[] | null) ?? [];
}

/** Primera y última fecha registrada en un flujo (null: en los dos). */
export async function leerRango(flujo: Flujo | null): Promise<{ primera: string; ultima: string } | null> {
  return rangoCacheado(await tokenDeSesion(), flujo);
}
async function rangoCacheado(token: string, flujo: Flujo | null): Promise<{ primera: string; ultima: string } | null> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_DATOS);
  const extremo = (ascending: boolean) => {
    const q = clienteConToken(token).from("fin_movimientos").select("fecha").eq("anulado", false);
    return (flujo ? q.eq("flujo", flujo) : q).order("fecha", { ascending }).limit(1);
  };
  const [a, b] = await Promise.all([extremo(true), extremo(false)]);
  return a.data?.[0] && b.data?.[0] ? { primera: a.data[0].fecha, ultima: b.data[0].fecha } : null;
}

/** Años con datos (movimientos o historial), para los selectores. */
export async function leerAnios(): Promise<number[]> {
  const actual = Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric" }).format(new Date()));
  return aniosCacheado(await tokenDeSesion(), actual);
}
async function aniosCacheado(token: string, actual: number): Promise<number[]> {
  "use cache";
  cacheTag(ETIQUETAS.movimientos);
  cacheLife(VIDA_CATALOGO);
  const sb = clienteConToken(token);
  const [h, primero] = await Promise.all([
    sb.from("fin_pyg_historico").select("anio").order("anio").limit(1),
    sb.from("fin_movimientos").select("fecha").order("fecha").limit(1),
  ]);
  const desde = Math.min(
    h.data?.[0]?.anio ?? actual,
    primero.data?.[0]?.fecha ? Number(primero.data[0].fecha.slice(0, 4)) : actual,
  );
  return Array.from({ length: actual - desde + 1 }, (_, i) => actual - i);
}

export interface CambioColumna {
  id: number;
  cuenta_id: number;
  accion: "crear" | "renombrar" | "quitar";
  antes: string | null;
  despues: string | null;
  usuario_id: string;
  fecha: string;
}

/** Columnas de bancos agregadas, renombradas o quitadas desde la hoja del flujo mayor (database/24). */
export async function leerCambiosColumnas(limite = 200): Promise<CambioColumna[]> {
  return cambiosColumnasCacheados(await tokenDeSesion(), limite);
}
async function cambiosColumnasCacheados(token: string, limite: number): Promise<CambioColumna[]> {
  "use cache";
  cacheTag(ETIQUETAS.catalogos);
  cacheLife(VIDA_DATOS);
  const { data, error } = await clienteConToken(token).from("fin_cambios_cuentas")
    .select("id, cuenta_id, accion, antes, despues, usuario_id, fecha").order("id", { ascending: false }).limit(limite);
  if (error) {
    if (error.code !== "42P01" && error.code !== "PGRST205") console.error("[cache] columnas:", error.message);
    return [];
  }
  return (data ?? []) as CambioColumna[];
}
