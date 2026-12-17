"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETAS } from "@/lib/cache";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";

async function soloGerencia(): Promise<ResultadoAccion | null> {
  const perfil = await obtenerSesion();
  if (perfil.rol !== "gerente") return { ok: false, error: "Solo gerencia puede cambiar la configuración." };
  // Con la configuración cerrada la base ignora el cambio sin dar error: se comprueba antes
  const { data } = await (await crearClienteServidor()).rpc("seg_configuracion_abierta");
  return data === true ? null : { ok: false, error: "La configuración se volvió a cerrar. Escriba su clave de corrección para continuar." };
}

/** Abre la configuración por 15 minutos con la clave de corrección de gerencia. */
export async function abrirConfiguracion(clave: string): Promise<ResultadoAccion> {
  await obtenerSesion();
  const c = z.string().regex(/^\d{4,8}$/).safeParse(clave);
  if (!c.success) return { ok: false, error: "La clave tiene de 4 a 8 números." };
  const { data, error } = await (await crearClienteServidor()).rpc("seg_abrir_configuracion", { p_clave: c.data });
  if (error) return { ok: false, error: "No se pudo abrir la configuración. Inténtelo de nuevo." };
  const r = data as { ok?: boolean; error?: string };
  return r.ok ? { ok: true } : { ok: false, error: r.error ?? "Clave incorrecta." };
}

function refrescar() {
  updateTag(ETIQUETAS.catalogos);
  updateTag(ETIQUETAS.movimientos);
}

function errorDb(e: { message: string; code?: string }): ResultadoAccion {
  if (e.code === "23505") return { ok: false, error: "Ya existe uno con ese nombre." };
  return { ok: false, error: "No se pudo guardar. Intenta de nuevo." };
}

/* ---------------- Conceptos ---------------- */
const esquemaCategoria = z.object({
  id: z.number().int().positive().nullable(),
  flujo: z.enum(["mayor", "menor"]),
  tipo: z.enum(["ingreso", "egreso"]),
  nombre: z.string().trim().min(2, "Escribe el nombre del concepto.").max(60),
  activo: z.boolean(),
  negocio_id: z.number().int().positive().nullable().optional(),
});

export async function guardarCategoria(datos: z.input<typeof esquemaCategoria>): Promise<ResultadoAccion> {
  const no = await soloGerencia();
  if (no) return no;
  const d = esquemaCategoria.safeParse(datos);
  if (!d.success) return { ok: false, error: d.error.issues[0]?.message ?? "Datos no válidos." };
  const sb = await crearClienteServidor();
  const { id, ...fila } = d.data;
  const { error } = id
    ? await sb.from("fin_categorias").update({ nombre: fila.nombre, activo: fila.activo }).eq("id", id)
    : await sb.from("fin_categorias").insert({ ...fila, orden: 99 });
  if (error) return errorDb(error);
  refrescar();
  return { ok: true, mensaje: id ? "Concepto actualizado." : "Concepto creado." };
}

const esquemaDetalle = z.object({
  id: z.number().int().positive().nullable(),
  categoria_id: z.number().int().positive(),
  nombre: z.string().trim().min(1, "Escribe el nombre del detalle.").max(60),
  linea_pyg: z.string().min(1).max(40),
  activo: z.boolean(),
});

export async function guardarDetalle(datos: z.input<typeof esquemaDetalle>): Promise<ResultadoAccion> {
  const no = await soloGerencia();
  if (no) return no;
  const d = esquemaDetalle.safeParse(datos);
  if (!d.success) return { ok: false, error: d.error.issues[0]?.message ?? "Datos no válidos." };
  const sb = await crearClienteServidor();
  const { id, ...fila } = d.data;
  const { error } = id
    ? await sb.from("fin_subcategorias").update({ nombre: fila.nombre, linea_pyg: fila.linea_pyg, activo: fila.activo }).eq("id", id)
    : await sb.from("fin_subcategorias").insert({ ...fila, orden: 99 });
  if (error) return errorDb(error);
  refrescar();
  return { ok: true, mensaje: id ? "Detalle actualizado. El estado de resultados ya lo refleja." : "Detalle agregado." };
}

/* ---------------- Cuentas ---------------- */
const esquemaCuenta = z.object({
  id: z.number().int().positive().nullable(),
  nombre: z.string().trim().min(2, "Escribe el nombre de la cuenta.").max(60),
  tipo: z.enum(["efectivo", "banco", "caja_menor"]),
  moneda: z.enum(["PEN", "USD"]),
  negocio_id: z.number().int().positive().nullable(),
  responsable_id: z.string().uuid().nullable(),
  saldo_inicial: z.number().min(-99_999_999).max(99_999_999),
  activo: z.boolean(),
});

export async function guardarCuenta(datos: z.input<typeof esquemaCuenta>): Promise<ResultadoAccion> {
  const no = await soloGerencia();
  if (no) return no;
  const d = esquemaCuenta.safeParse(datos);
  if (!d.success) return { ok: false, error: d.error.issues[0]?.message ?? "Datos no válidos." };
  const sb = await crearClienteServidor();
  const { id, ...fila } = d.data;
  const registro = {
    ...fila,
    flujo: fila.tipo === "caja_menor" ? "menor" : "mayor",
    responsable_id: fila.tipo === "caja_menor" ? fila.responsable_id : null,
  };
  const { error } = id
    ? await sb.from("fin_cuentas").update(registro).eq("id", id)
    : await sb.from("fin_cuentas").insert({ ...registro, orden: 50 });
  if (error) return errorDb(error);
  refrescar();
  return { ok: true, mensaje: id ? "Cuenta actualizada." : "Cuenta creada." };
}

/* ---------------- Metas y parámetros ---------------- */
const esquemaParametros = z.array(z.object({ clave: z.string().min(1).max(60), valor: z.number().min(-10).max(10) })).max(50);

export async function guardarParametros(lista: { clave: string; valor: number }[]): Promise<ResultadoAccion> {
  const no = await soloGerencia();
  if (no) return no;
  const d = esquemaParametros.safeParse(lista);
  if (!d.success) return { ok: false, error: "Valores no válidos." };
  const sb = await crearClienteServidor();
  for (const p of d.data) {
    const { error } = await sb.from("fin_parametros").update({ valor: p.valor }).eq("clave", p.clave);
    if (error) return errorDb(error);
  }
  refrescar();
  return { ok: true, mensaje: "Metas guardadas. Los semáforos ya usan los nuevos valores." };
}

/* ---------------- Cierre de meses ---------------- */
const esquemaCierre = z.object({
  ambito: z.enum(["mayor", "caja", "administracion"]),
  ref: z.number().int().min(0),
  anio: z.number().int().min(2000).max(2100),
  mes: z.number().int().min(1).max(12),
  cerrar: z.boolean(),
});

export async function alternarCierre(datos: z.input<typeof esquemaCierre>): Promise<ResultadoAccion> {
  const no = await soloGerencia();
  if (no) return no;
  const perfil = await obtenerSesion();
  const d = esquemaCierre.safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos no válidos." };
  const sb = await crearClienteServidor();
  const { ambito, ref, anio, mes, cerrar } = d.data;
  const { error } = cerrar
    ? await sb.from("cie_cierres").upsert({ ambito, ref_id: ref, anio, mes, cerrado_por: perfil.id })
    : await sb.from("cie_cierres").delete().match({ ambito, ref_id: ref, anio, mes });
  if (error) return errorDb(error);
  refrescar();
  return { ok: true, mensaje: cerrar ? "Mes cerrado." : "Mes reabierto: se corrige sin clave hasta que se vuelva a cerrar." };
}
