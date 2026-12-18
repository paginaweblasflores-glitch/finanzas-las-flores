"use server";

/** Registro de administración: ventas de cada día, metas del mes y planilla. Solo el usuario de administración de cada empresa. */
import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETA_ADMINISTRACION } from "@/lib/administracion";
import { AREAS, TIPOS_PAGO } from "@/lib/planilla";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";
import { hoyLima } from "@/lib/utils";

/** Monto escrito como en el Excel: 1,234.50 · 1234,5 · vacío. */
function leerNumero(texto: string, decimales = 2): number | null {
  const t = texto.replace(/S\/|\s/g, "").replace(/−/g, "-").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!t) return null;
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return NaN;
  const f = 10 ** decimales;
  return Math.round(Number(t) * f) / f;
}

async function administracion() {
  const perfil = await obtenerSesion();
  if (perfil.rol !== "administracion" || !perfil.negocio_id) return null;
  return perfil;
}

function error(e: { message: string; code?: string }, que: string): ResultadoAccion {
  if (e.code === "P0001") return { ok: false, error: e.message, clave: true };
  if (e.code === "42501") return { ok: false, error: "Su usuario no puede cambiar este registro." };
  if (e.code === "42P01" || e.code === "PGRST205") return { ok: false, error: "Falta ejecutar database/17_administracion.sql en la base de datos." };
  console.error(`[administracion] ${que}:`, e.code, e.message);
  return { ok: false, error: "No se pudo guardar. Inténtelo de nuevo." };
}

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const clave = z.string().max(8).optional();

type Cliente = Awaited<ReturnType<typeof crearClienteServidor>>;

/** ¿La empresa ya cerró ese mes? Sus cambios piden la clave de corrección. */
async function mesCerrado(sb: Cliente, anio: number, mes: number): Promise<boolean> {
  const { data } = await sb.rpc("adm_mes_pasado", { p_anio: anio, p_mes: mes });
  return data === true;
}

/**
 * Guarda; si el mes está cerrado, con la clave de esa celda: la base se abre solo para este guardado
 * y se vuelve a cerrar al terminar (la base rechaza cualquier cambio de un mes cerrado sin ella).
 */
async function escribir(sb: Cliente, cerrado: boolean, claveCelda: string | undefined, que: string,
  hacer: () => PromiseLike<{ error: { message: string; code?: string } | null }>): Promise<ResultadoAccion> {
  if (cerrado) {
    if (!claveCelda || !/^\d{4,8}$/.test(claveCelda)) return { ok: false, error: "Mes cerrado: escriba su clave de corrección.", clave: true };
    const a = await sb.rpc("adm_abrir_edicion", { p_clave: claveCelda });
    if (a.error) {
      if (a.error.code === "PGRST202" || a.error.code === "42883") return { ok: false, error: "Falta ejecutar database/20 y 21 en la base de datos." };
      return error(a.error, que);
    }
    const r = a.data as { error?: string } | null;
    if (r?.error) return { ok: false, error: r.error, clave: true };
  }
  try {
    const r = await hacer();
    if (r.error) return error(r.error, que);
  } finally {
    if (cerrado) await sb.rpc("adm_cerrar_edicion");
  }
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true };
}

export async function guardarVenta(datos: { puntoId: number; fecha: string; importe: string; clave?: string }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración registra las ventas." };
  const d = z.object({ puntoId: z.number().int().positive(), fecha, importe: z.string().max(20), clave }).safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  if (d.data.fecha > hoyLima()) return { ok: false, error: "No se registran ventas de días que todavía no llegan." };
  const importe = leerNumero(d.data.importe);
  if (Number.isNaN(importe)) return { ok: false, error: "Escriba solo el monto, por ejemplo 12,500.50." };
  if (importe !== null && importe < 0) return { ok: false, error: "La venta no puede ser negativa." };

  const sb = await crearClienteServidor();
  const cerrado = await mesCerrado(sb, Number(d.data.fecha.slice(0, 4)), Number(d.data.fecha.slice(5, 7)));
  return escribir(sb, cerrado, d.data.clave, "venta", () => importe === null
    ? sb.from("adm_ventas").delete().eq("punto_id", d.data.puntoId).eq("fecha", d.data.fecha)
    : sb.from("adm_ventas").upsert({ punto_id: d.data.puntoId, fecha: d.data.fecha, importe, actualizado_por: perfil.id, actualizado_en: new Date().toISOString() }));
}

export async function guardarMeta(datos: { puntoId: number; anio: number; mes: number; meta: string; clave?: string }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración define las metas." };
  const d = z.object({ puntoId: z.number().int().positive(), anio: z.number().int().min(2000).max(2100), mes: z.number().int().min(1).max(12), meta: z.string().max(20), clave }).safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const meta = leerNumero(d.data.meta);
  if (Number.isNaN(meta) || (meta !== null && meta < 0)) return { ok: false, error: "Escriba la meta del mes, por ejemplo 470,000." };
  const sb = await crearClienteServidor();
  return escribir(sb, await mesCerrado(sb, d.data.anio, d.data.mes), d.data.clave, "meta", () => meta === null
    ? sb.from("adm_metas").delete().eq("punto_id", d.data.puntoId).eq("anio", d.data.anio).eq("mes", d.data.mes)
    : sb.from("adm_metas").upsert({ punto_id: d.data.puntoId, anio: d.data.anio, mes: d.data.mes, meta }));
}

const periodo = z.object({ anio: z.number().int().min(2000).max(2100), mes: z.number().int().min(1).max(12) });

/** Clientes atendidos en el mes. Un mes cerrado se completa sin clave si estaba vacío; corregirlo la pide. */
export async function guardarClientes(datos: { anio: number; mes: number; clientes: string; clave?: string }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil?.negocio_id) return { ok: false, error: "Solo administración registra los clientes." };
  const d = periodo.extend({ clientes: z.string().max(12), clave }).safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const { anio, mes } = d.data;
  if (`${anio}-${String(mes).padStart(2, "0")}` > hoyLima().slice(0, 7)) return { ok: false, error: "Ese mes todavía no llega." };
  const clientes = leerNumero(d.data.clientes);
  if (clientes !== null && (!Number.isInteger(clientes) || clientes < 1 || clientes > 1_000_000)) return { ok: false, error: "Escriba la cantidad de clientes, por ejemplo 8,500." };
  const negocio = perfil.negocio_id;
  const sb = await crearClienteServidor();
  const previo = await sb.from("adm_clientes").select("clientes").eq("negocio_id", negocio).eq("anio", anio).eq("mes", mes).maybeSingle();
  if (previo.error) return error(previo.error, "clientes");
  const pideClave = previo.data !== null && await mesCerrado(sb, anio, mes);
  return escribir(sb, pideClave, d.data.clave, "clientes", () => clientes === null
    ? sb.from("adm_clientes").delete().eq("negocio_id", negocio).eq("anio", anio).eq("mes", mes)
    : sb.from("adm_clientes").upsert({ negocio_id: negocio, anio, mes, clientes, actualizado_por: perfil.id, actualizado_en: new Date().toISOString() }));
}

export async function agregarColaborador(datos: { anio: number; mes: number; area: string }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración registra la planilla." };
  const d = periodo.extend({ area: z.enum(AREAS) }).safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const sb = await crearClienteServidor();
  const { data: ultimo } = await sb.from("adm_planilla").select("orden").eq("negocio_id", perfil.negocio_id!).eq("anio", d.data.anio).eq("mes", d.data.mes)
    .order("orden", { ascending: false }).limit(1).maybeSingle();
  const r = await sb.from("adm_planilla").insert({
    negocio_id: perfil.negocio_id, anio: d.data.anio, mes: d.data.mes, area: d.data.area, colaborador: "", orden: (ultimo?.orden ?? 0) + 1,
    dias_descanso: 4, feriados: 0, actualizado_por: perfil.id,
  }).select("id").single();
  if (r.error) return error(r.error, "agregar");
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true, id: r.data.id };
}

const TEXTOS = ["cargo", "colaborador", "horario", "dia_descanso"] as const;
const NUMEROS = ["sueldo_mensual", "horas_dia", "pago_fijo", "dias_trabajados", "dias_descanso", "feriados", "vacaciones", "cumpleanos", "otros",
  "adelanto", "buena_salud", "inventario", "desc_planilla", "faltas", "tardanza_min", "factor_tardanza", "otros_desc"] as const;

export async function cambiarPlanilla(datos: { id: number; campo: string; valor: string; clave?: string }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración registra la planilla." };
  const d = z.object({ id: z.number().int().positive(), campo: z.string(), valor: z.string().max(120), clave }).safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const { campo, valor } = d.data;
  let nuevo: string | number | null;
  if ((TEXTOS as readonly string[]).includes(campo)) nuevo = valor.trim().toUpperCase().slice(0, 120);
  else if (campo === "area") {
    if (!(AREAS as readonly string[]).includes(valor)) return { ok: false, error: "Elija el área." };
    nuevo = valor;
  } else if (campo === "tipo_pago") {
    if (!(TIPOS_PAGO as readonly string[]).includes(valor)) return { ok: false, error: "Elija el tipo de pago." };
    nuevo = valor;
  } else if ((NUMEROS as readonly string[]).includes(campo)) {
    const n = leerNumero(valor, campo === "dias_trabajados" ? 4 : 2);
    if (Number.isNaN(n)) return { ok: false, error: "Escriba solo números, por ejemplo 1,250.50." };
    if (n !== null && n < 0) return { ok: false, error: "No se aceptan números negativos." };
    if (campo === "horas_dia" && !n) return { ok: false, error: "Las horas por día no pueden quedar en cero." };
    nuevo = campo === "pago_fijo" ? n : (n ?? 0);
  } else return { ok: false, error: "Esa columna se calcula sola." };

  const sb = await crearClienteServidor();
  const fila = await sb.from("adm_planilla").select("anio, mes, area, colaborador, horario, dia_descanso, sueldo_mensual").eq("id", d.data.id).maybeSingle();
  if (fila.error) return error(fila.error, "cambiar");
  if (!fila.data) return { ok: false, error: "Esa fila ya no existe o es de otra empresa." };
  const cambios: Record<string, string | number | null> = { [campo]: nuevo };
  // Planilla y cargo: el nombre (y su horario, descanso y sueldo) sale solo si ese cargo lo tiene una sola persona
  if (campo === "cargo" && nuevo && !fila.data.colaborador) Object.assign(cambios, await quienTieneCargo(sb, perfil.negocio_id!, fila.data, String(nuevo)));
  return escribir(sb, await mesCerrado(sb, fila.data.anio, fila.data.mes), d.data.clave, "cambiar", () =>
    sb.from("adm_planilla").update({ ...cambios, actualizado_por: perfil.id, actualizado_en: new Date().toISOString() }).eq("id", d.data.id));
}

/** El colaborador que tuvo ese cargo en esa planilla el último mes en que alguien lo tuvo; nada si eran varios. */
async function quienTieneCargo(sb: Cliente, negocio: number,
  fila: { anio: number; mes: number; area: string; horario: string; dia_descanso: string; sueldo_mensual: number | string }, cargo: string) {
  const { data } = await sb.from("adm_planilla").select("anio, mes, colaborador, horario, dia_descanso, sueldo_mensual, horas_dia")
    .eq("negocio_id", negocio).eq("area", fila.area).eq("cargo", cargo).neq("colaborador", "")
    .lte("anio", fila.anio).order("anio", { ascending: false }).order("mes", { ascending: false }).limit(20);
  const previas = (data ?? []).filter((x) => x.anio * 100 + x.mes <= fila.anio * 100 + fila.mes);
  if (!previas.length) return {};
  const ultimo = previas.filter((x) => x.anio === previas[0].anio && x.mes === previas[0].mes);
  if (new Set(ultimo.map((x) => x.colaborador)).size !== 1) return {};
  const p = ultimo[0];
  return {
    colaborador: p.colaborador,
    ...(fila.horario ? {} : { horario: p.horario }),
    ...(fila.dia_descanso ? {} : { dia_descanso: p.dia_descanso }),
    ...(Number(fila.sueldo_mensual) ? {} : { sueldo_mensual: p.sueldo_mensual, horas_dia: p.horas_dia }),
  };
}

export async function quitarColaborador(id: number): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración registra la planilla." };
  const sb = await crearClienteServidor();
  const r = await sb.from("adm_planilla").delete().eq("id", id).select("id");
  if (r.error) return error(r.error, "quitar");
  if (!r.data?.length) return { ok: false, error: "Esa fila ya no existe o es de otra empresa." };
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true };
}

/** Empieza el mes con el mismo personal del mes anterior: datos fijos, sin días ni montos del mes. */
export async function copiarMesAnterior(datos: { anio: number; mes: number }): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración registra la planilla." };
  const d = periodo.safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const { anio, mes } = d.data;
  const antes = mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
  const sb = await crearClienteServidor();
  const ya = await sb.from("adm_planilla").select("id", { count: "exact", head: true }).eq("negocio_id", perfil.negocio_id!).eq("anio", anio).eq("mes", mes);
  if (ya.error) return error(ya.error, "copiar");
  if (ya.count) return { ok: false, error: "Este mes ya tiene personal registrado." };
  const prev = await sb.from("adm_planilla").select("orden, area, cargo, colaborador, horario, dia_descanso, sueldo_mensual, horas_dia, buena_salud, desc_planilla, factor_tardanza")
    .eq("negocio_id", perfil.negocio_id!).eq("anio", antes.anio).eq("mes", antes.mes).eq("tipo_pago", "PAGO NORMAL").order("orden");
  if (prev.error) return error(prev.error, "copiar");
  if (!prev.data?.length) return { ok: false, error: "El mes anterior no tiene planilla para copiar." };
  const r = await sb.from("adm_planilla").insert(prev.data.map((f) => ({ ...f, negocio_id: perfil.negocio_id, anio, mes, dias_descanso: 4, actualizado_por: perfil.id })));
  if (r.error) return error(r.error, "copiar");
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true, mensaje: `Se copiaron ${prev.data.length} colaboradores del mes anterior.` };
}


// ---------------------------------------------------------------------
// Columnas de la hoja de ventas (puntos de venta de su empresa)
// ---------------------------------------------------------------------
const nombrePunto = z.string().trim().min(2, "Escriba el nombre del punto de venta.").max(40, "Use un nombre más corto (40 letras).");

function errorPunto(e: { message: string; code?: string }): ResultadoAccion {
  if (e.code === "23505") return { ok: false, error: "Ya hay un punto de venta con ese nombre." };
  if (e.code === "42501") return { ok: false, error: "Falta ejecutar database/22_columnas_ventas.sql en la base de datos." };
  return error(e, "punto de venta");
}

/** Columna nueva al final, o antes de la columna `antesDe`. */
export async function crearPunto(nombre: string, antesDe?: number): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración maneja los puntos de venta." };
  const d = nombrePunto.safeParse(nombre);
  if (!d.success) return { ok: false, error: d.error.issues[0].message };
  const texto = d.data.toUpperCase();
  const sb = await crearClienteServidor();
  const todos = await sb.from("adm_puntos_venta").select("id, nombre, activo, orden").eq("negocio_id", perfil.negocio_id!);
  if (todos.error) return errorPunto(todos.error);
  const igual = todos.data.find((p) => p.nombre === texto);
  if (igual?.activo) return { ok: false, error: "Ya hay un punto de venta con ese nombre." };
  const activos = todos.data.filter((p) => p.activo);
  const destino = activos.find((p) => p.id === antesDe);
  let orden = Math.max(0, ...activos.map((p) => p.orden)) + 1;
  if (destino) {
    // Hace espacio: las columnas desde la elegida se corren una posición a la derecha
    orden = destino.orden;
    for (const p of activos.filter((x) => x.orden >= destino.orden).sort((a, b) => b.orden - a.orden)) {
      const m = await sb.from("adm_puntos_venta").update({ orden: p.orden + 1 }).eq("id", p.id);
      if (m.error) return errorPunto(m.error);
    }
  }
  // Si se quitó antes con el mismo nombre, vuelve (con sus ventas pasadas)
  const r = igual
    ? await sb.from("adm_puntos_venta").update({ activo: true, orden }).eq("id", igual.id)
    : await sb.from("adm_puntos_venta").insert({ negocio_id: perfil.negocio_id, nombre: texto, orden });
  if (r.error) return errorPunto(r.error);
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true };
}

export async function renombrarPunto(id: number, nombre: string): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración maneja los puntos de venta." };
  const d = nombrePunto.safeParse(nombre);
  if (!d.success || !Number.isInteger(id)) return { ok: false, error: d.success ? "Datos incompletos." : d.error.issues[0].message };
  const r = await (await crearClienteServidor()).from("adm_puntos_venta").update({ nombre: d.data.toUpperCase() }).eq("id", id).select("id");
  if (r.error) return errorPunto(r.error);
  if (!r.data?.length) return { ok: false, error: "Falta ejecutar database/22_columnas_ventas.sql en la base de datos." };
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true };
}

/** No borra ventas: la columna deja de aparecer en los meses sin ventas suyas. */
export async function quitarPunto(id: number): Promise<ResultadoAccion> {
  const perfil = await administracion();
  if (!perfil) return { ok: false, error: "Solo administración maneja los puntos de venta." };
  if (!Number.isInteger(id)) return { ok: false, error: "Datos incompletos." };
  const r = await (await crearClienteServidor()).from("adm_puntos_venta").update({ activo: false }).eq("id", id).select("id");
  if (r.error) return errorPunto(r.error);
  if (!r.data?.length) return { ok: false, error: "Falta ejecutar database/22_columnas_ventas.sql en la base de datos." };
  updateTag(ETIQUETA_ADMINISTRACION);
  return { ok: true };
}
