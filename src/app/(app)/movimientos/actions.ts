"use server";

/**
 * Acciones compartidas por Flujo mayor y Flujo menor.
 * La base valida permisos (RLS), periodos cerrados y que el concepto
 * corresponda al flujo; aquí se valida el formato con zod.
 */
import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETAS, leerCatalogos } from "@/lib/cache";
import { obtenerSesion, soloLectura } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";

const texto = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

const esquemaMovimiento = z
  .object({
    id: z.number().int().positive().optional().nullable(),
    flujo: z.enum(["mayor", "menor"]),
    tipo: z.enum(["ingreso", "egreso", "transferencia"]),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida."),
    negocio_id: z.number().int().positive("Elige el negocio."),
    cuenta_id: z.number().int().positive("Elige la cuenta."),
    cuenta_destino_id: z.number().int().positive().optional().nullable(),
    subcategoria_id: z.number().int().positive().optional().nullable(),
    medio_pago: z.enum(["efectivo", "tarjeta", "yape", "transferencia"]).optional().nullable(),
    importe: z.number({ message: "Ingresa el importe." }).positive("El importe debe ser mayor a 0.").max(99_999_999),
    con_comision: z.boolean().optional(),
    descripcion: texto(300),
    responsable: texto(80),
    comprobante: texto(40),
  })
  .superRefine((m, ctx) => {
    if (m.tipo === "transferencia") {
      if (!m.cuenta_destino_id) ctx.addIssue({ code: "custom", message: "Elige a dónde va el dinero." });
      if (m.cuenta_destino_id === m.cuenta_id) ctx.addIssue({ code: "custom", message: "El origen y el destino no pueden ser la misma cuenta." });
    } else if (!m.subcategoria_id) {
      ctx.addIssue({ code: "custom", message: "Elige el concepto y su detalle." });
    }
    const hoy = new Date();
    const limite = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 31).toISOString().slice(0, 10);
    if (m.fecha > limite) ctx.addIssue({ code: "custom", message: "La fecha está muy adelante." });
  });

export type DatosMovimiento = z.input<typeof esquemaMovimiento>;

function mensajeDb(error: { message: string; code?: string }): string {
  if (error.code === "42501" || /row-level security/i.test(error.message)) {
    return "No tienes permiso para registrar o cambiar este movimiento.";
  }
  if (error.code === "P0001") return error.message;
  return "No se pudo guardar. Revisa los datos e intenta de nuevo.";
}

const SOLO_VER: ResultadoAccion = { ok: false, error: "Gerencia solo puede ver los movimientos; los registran las contadoras." };

export async function guardarMovimiento(datos: DatosMovimiento): Promise<ResultadoAccion> {
  const perfil = await obtenerSesion();
  if (soloLectura(perfil.rol)) return SOLO_VER;
  const leido = esquemaMovimiento.safeParse(datos);
  if (!leido.success) return { ok: false, error: leido.error.issues[0]?.message ?? "Datos incompletos." };
  const m = leido.data;

  const { cuentas, categorias, parametros } = await leerCatalogos();
  const destino = cuentas.find((c) => c.id === m.cuenta_destino_id);

  // Entrega a una caja menor con responsable: queda pendiente hasta que la confirme
  const estado = m.tipo === "transferencia" && destino?.tipo === "caja_menor" && destino.responsable_id ? "pendiente" : "confirmado";

  const fila = {
    flujo: m.flujo,
    tipo: m.tipo,
    fecha: m.fecha,
    negocio_id: m.negocio_id,
    cuenta_id: m.cuenta_id,
    cuenta_destino_id: m.tipo === "transferencia" ? m.cuenta_destino_id : null,
    subcategoria_id: m.tipo === "transferencia" ? null : m.subcategoria_id,
    medio_pago: m.medio_pago ?? null,
    importe: Math.round(m.importe * 100) / 100,
    descripcion: m.descripcion,
    responsable: m.responsable,
    comprobante: m.comprobante,
  };

  const sb = await crearClienteServidor();

  if (m.id) {
    const { error } = await sb.from("fin_movimientos").update(fila).eq("id", m.id);
    if (error) return { ok: false, error: mensajeDb(error) };
    // Si es una venta con tarjeta, su comisión ligada se recalcula
    const tasa = parametros.comision_culqi ?? 0.036;
    await sb
      .from("fin_movimientos")
      .update({ importe: Math.round(fila.importe * tasa * 100) / 100, fecha: fila.fecha, negocio_id: fila.negocio_id })
      .eq("origen_id", m.id)
      .eq("anulado", false);
    updateTag(ETIQUETAS.movimientos);
    return { ok: true, mensaje: "Movimiento actualizado.", id: m.id };
  }

  const { data: creado, error } = await sb
    .from("fin_movimientos")
    .insert({ ...fila, estado, creado_por: perfil.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: mensajeDb(error) };

  // Venta con tarjeta: la comisión de Culqi se registra sola, ligada a la venta
  if (m.flujo === "mayor" && m.tipo === "ingreso" && m.medio_pago === "tarjeta" && m.con_comision) {
    const sub = categorias
      .find((c) => c.flujo === "mayor" && c.tipo === "egreso" && c.nombre === "Comisiones de cobro")
      ?.subcategorias.find((s) => s.nombre === "Culqi");
    const tasa = parametros.comision_culqi ?? 0.036;
    const comision = Math.round(fila.importe * tasa * 100) / 100;
    if (sub && comision > 0) {
      await sb.from("fin_movimientos").insert({
        flujo: "mayor",
        tipo: "egreso",
        fecha: fila.fecha,
        negocio_id: fila.negocio_id,
        cuenta_id: fila.cuenta_id,
        subcategoria_id: sub.id,
        medio_pago: "tarjeta",
        importe: comision,
        descripcion: `Comisión Culqi ${(tasa * 100).toFixed(1)}%`,
        comprobante: fila.comprobante,
        origen_id: creado.id,
        creado_por: perfil.id,
      });
    }
  }

  updateTag(ETIQUETAS.movimientos);
  return {
    ok: true,
    id: creado.id,
    mensaje: estado === "pendiente" ? "Entrega registrada. Queda pendiente hasta que la caja la confirme." : "Movimiento registrado.",
  };
}

const esquemaAnular = z.object({
  id: z.number().int().positive(),
  motivo: z.string().trim().min(3, "Escribe el motivo de la anulación.").max(200),
});

export async function anularMovimiento(id: number, motivo: string): Promise<ResultadoAccion> {
  if (soloLectura((await obtenerSesion()).rol)) return SOLO_VER;
  const leido = esquemaAnular.safeParse({ id, motivo });
  if (!leido.success) return { ok: false, error: leido.error.issues[0]?.message ?? "Datos incompletos." };

  const sb = await crearClienteServidor();
  const { error } = await sb
    .from("fin_movimientos")
    .update({ anulado: true, anulado_motivo: leido.data.motivo })
    .or(`id.eq.${leido.data.id},origen_id.eq.${leido.data.id}`);
  if (error) return { ok: false, error: mensajeDb(error) };

  updateTag(ETIQUETAS.movimientos);
  return { ok: true, mensaje: "Movimiento anulado. Queda en el historial." };
}

const esquemaConfirmar = z.object({
  id: z.number().int().positive(),
  aceptar: z.boolean(),
  nota: z.string().trim().max(200).optional(),
});

export async function confirmarEntrega(id: number, aceptar: boolean, nota?: string): Promise<ResultadoAccion> {
  if (soloLectura((await obtenerSesion()).rol)) return SOLO_VER;
  const leido = esquemaConfirmar.safeParse({ id, aceptar, nota });
  if (!leido.success) return { ok: false, error: "Datos no válidos." };
  if (!aceptar && !leido.data.nota) return { ok: false, error: "Indica por qué rechazas la entrega." };

  const sb = await crearClienteServidor();
  const { error } = await sb.rpc("fin_confirmar_entrega", {
    p_id: leido.data.id, p_aceptar: leido.data.aceptar, p_nota: leido.data.nota ?? null,
  });
  if (error) return { ok: false, error: mensajeDb(error) };

  updateTag(ETIQUETAS.movimientos);
  return { ok: true, mensaje: aceptar ? "Entrega confirmada. Ya suma a tu caja." : "Entrega rechazada. Se avisó al flujo mayor." };
}
