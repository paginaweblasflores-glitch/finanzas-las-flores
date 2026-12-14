"use server";

/**
 * Registrar, corregir y anular filas de las hojas de flujo mayor y flujo menor.
 * El navegador envía la fila tal como se escribió; aquí se vuelve a interpretar con la misma función
 * de la pantalla y la base valida permisos, meses cerrados y la clave de corrección.
 */
import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETAS, leerCatalogos } from "@/lib/cache";
import { interpretarMayor, interpretarMenor } from "@/lib/hojas";
import { contextoHoja } from "@/lib/hojas-servidor";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";
import { hoyLima } from "@/lib/utils";

const esquemaFila = z.object({
  id: z.number().int().positive().nullable(),
  variante: z.enum(["mayor", "menor"]),
  hoja: z.enum(["soles", "dolares"]),
  clave: z.string().max(8).nullable(),
  fila: z.object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escriba la fecha."),
    negocioId: z.number().int().positive().nullable(),
    concepto: z.string().max(80),
    detalle1: z.string().max(80),
    detalle2: z.string().trim().max(300),
    responsable: z.string().trim().max(80),
    comprobante: z.string().trim().max(40),
    importe: z.string().max(20),
    bancos: z.record(z.string().regex(/^\d+:(culqi|real|yape|ingreso|egreso)$/), z.string().max(20)),
  }),
});
export type DatosFila = z.input<typeof esquemaFila>;

function mensajeDb(error: { message: string; code?: string }): string {
  if (error.code === "P0001") return error.message;
  if (error.code === "PGRST202" || error.code === "42883") return "Falta ejecutar database/11_hojas_excel.sql en la base de datos.";
  if (error.code === "42501") return "No tiene permiso para registrar o cambiar esta fila.";
  console.error("[hoja] guardar:", error.code, error.message);
  return "No se pudo guardar. Revise los datos e inténtelo de nuevo.";
}

type RespuestaDb = { error?: string; clave?: boolean; id?: number; estado?: string } | null;

export async function guardarFila(datos: DatosFila): Promise<ResultadoAccion> {
  const perfil = await obtenerSesion();
  const leido = esquemaFila.safeParse(datos);
  if (!leido.success) return { ok: false, error: leido.error.issues[0]?.message ?? "Datos incompletos." };
  const { id, variante, hoja, fila, clave } = leido.data;
  if (perfil.rol !== (variante === "mayor" ? "flujo_mayor" : "flujo_menor")) return { ok: false, error: "Su usuario solo puede consultar esta hoja." };

  const hoy = hoyLima();
  const limite = new Date(Date.parse(hoy) + 31 * 864e5).toISOString().slice(0, 10);
  if (fila.fecha > limite) return { ok: false, error: "La fecha está muy adelante: revísela." };
  if (fila.fecha < "2020-01-01") return { ok: false, error: "La fecha es muy antigua: revísela." };

  const ctx = contextoHoja(await leerCatalogos(), variante, hoja, perfil.id);
  if (!ctx) return { ok: false, error: "No tiene una caja asignada." };
  const r = variante === "mayor" ? interpretarMayor(fila, ctx) : interpretarMenor(fila, ctx);
  if (!r.ok) return { ok: false, error: r.error };

  const sb = await crearClienteServidor();

  // Flor no debe registrar a mano un dinero que ya le enviaron por el sistema: lo confirma arriba
  if (variante === "menor" && !id && r.principal.tipo === "ingreso") {
    const { data } = await sb.from("fin_movimientos").select("id").eq("cuenta_destino_id", ctx.cajaId).eq("estado", "pendiente").eq("anulado", false).eq("importe", r.principal.importe).limit(1);
    if (data?.length) return { ok: false, error: "Ese monto ya está por confirmar arriba: confírmelo allí para no sumarlo dos veces." };
  }

  const { data, error } = await sb.rpc("fin_guardar_fila", { p_id: id, p_principal: r.principal, p_hijos: r.hijos, p_clave: clave });
  if (error) return { ok: false, error: mensajeDb(error) };
  const res = data as RespuestaDb;
  if (res?.error) return { ok: false, error: res.error, clave: res.clave };

  updateTag(ETIQUETAS.movimientos);
  return {
    ok: true, id: res?.id,
    mensaje: id ? "Corrección guardada." : res?.estado === "pendiente" ? "Entrega registrada: queda por confirmar en la caja." : "Fila registrada.",
  };
}

/** Comprueba la contraseña antes de abrir una fila de un mes finalizado. Al guardar, la base la vuelve a pedir. */
export async function verificarClave(clave: string): Promise<ResultadoAccion> {
  await obtenerSesion();
  if (!/^\d{4,8}$/.test(clave)) return { ok: false, error: "Escriba la contraseña." };
  const { data, error } = await (await crearClienteServidor()).rpc("seg_revisar_clave", { p_clave: clave });
  if (error) return { ok: false, error: mensajeDb(error) };
  return data ? { ok: false, error: data as string, clave: true } : { ok: true };
}

const esquemaAnular = z.object({
  id: z.number().int().positive(),
  motivo: z.string().trim().min(3, "Escriba el motivo de la anulación.").max(200),
  clave: z.string().max(8).nullable(),
});

export async function anularFila(id: number, motivo: string, clave: string | null): Promise<ResultadoAccion> {
  await obtenerSesion();
  const leido = esquemaAnular.safeParse({ id, motivo, clave });
  if (!leido.success) return { ok: false, error: leido.error.issues[0]?.message ?? "Datos incompletos." };
  const sb = await crearClienteServidor();
  const { data, error } = await sb.rpc("fin_anular_fila", { p_id: leido.data.id, p_motivo: leido.data.motivo, p_clave: leido.data.clave });
  if (error) return { ok: false, error: mensajeDb(error) };
  const res = data as RespuestaDb;
  if (res?.error) return { ok: false, error: res.error, clave: res.clave };
  updateTag(ETIQUETAS.movimientos);
  return { ok: true, mensaje: "Fila anulada. Queda en el historial." };
}

const esquemaConfirmar = z.object({
  id: z.number().int().positive(),
  aceptar: z.boolean(),
  nota: z.string().trim().max(200).optional(),
});

export async function confirmarEntrega(id: number, aceptar: boolean, nota?: string): Promise<ResultadoAccion> {
  if ((await obtenerSesion()).rol !== "flujo_menor") return { ok: false, error: "Solo la responsable de la caja confirma las entregas." };
  const leido = esquemaConfirmar.safeParse({ id, aceptar, nota });
  if (!leido.success) return { ok: false, error: "Datos no válidos." };
  if (!aceptar && !leido.data.nota) return { ok: false, error: "Indique por qué rechaza la entrega." };

  const sb = await crearClienteServidor();
  const { error } = await sb.rpc("fin_confirmar_entrega", { p_id: leido.data.id, p_aceptar: leido.data.aceptar, p_nota: leido.data.nota ?? null });
  if (error) return { ok: false, error: mensajeDb(error) };

  updateTag(ETIQUETAS.movimientos);
  return { ok: true, mensaje: aceptar ? "Entrega confirmada. Ya suma a su caja." : "Entrega rechazada. Se avisó al flujo mayor." };
}
