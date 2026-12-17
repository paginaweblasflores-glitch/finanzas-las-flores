"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { esquemaSupuestos, type Supuestos } from "@/lib/pronostico";
import { ETIQUETA_PRONOSTICO } from "@/lib/pronostico-servidor";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";

const destino = z.object({ negocio: z.number().int().positive(), anio: z.number().int().min(2020).max(2100) });

/** Solo gerencia cambia los supuestos del pronóstico (la base también lo exige con RLS). */
async function gerencia() {
  const perfil = await obtenerSesion();
  return perfil.rol === "gerente" ? perfil : null;
}

function fallo(e: { message: string; code?: string }): ResultadoAccion {
  if (e.code === "42P01" || e.code === "PGRST205") return { ok: false, error: "Falta ejecutar database/29_pronostico_contable.sql en la base de datos." };
  if (e.code === "42501") return { ok: false, error: "Solo gerencia puede cambiar el pronóstico." };
  return { ok: false, error: "No se pudo guardar. Inténtelo de nuevo." };
}

export async function guardarSupuestos(datos: { negocio: number; anio: number; supuestos: Supuestos }): Promise<ResultadoAccion> {
  const perfil = await gerencia();
  if (!perfil) return { ok: false, error: "Solo gerencia puede cambiar el pronóstico." };
  const d = destino.safeParse(datos);
  const s = esquemaSupuestos.safeParse(datos.supuestos);
  if (!d.success || !s.success) return { ok: false, error: "Revise los números: no se aceptan negativos ni celdas vacías." };
  const sb = await crearClienteServidor();
  const { error } = await sb.from("pro_supuestos").upsert({
    negocio_id: d.data.negocio, anio: d.data.anio, datos: s.data, actualizado_por: perfil.id, actualizado_en: new Date().toISOString(),
  });
  if (error) return fallo(error);
  updateTag(ETIQUETA_PRONOSTICO);
  return { ok: true, mensaje: "Pronóstico actualizado." };
}

/**
 * Crea el pronóstico de un año: copia los supuestos del año anterior de la misma empresa
 * o, si no hay, los de otra empresa del mismo año; si no hay ninguno, empieza en cero.
 */
export async function crearPronostico(datos: { negocio: number; anio: number }): Promise<ResultadoAccion> {
  const perfil = await gerencia();
  if (!perfil) return { ok: false, error: "Solo gerencia puede crear el pronóstico." };
  const d = destino.safeParse(datos);
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  const sb = await crearClienteServidor();
  const { data: base, error: e1 } = await sb.from("pro_supuestos").select("negocio_id, anio, datos")
    .or(`and(negocio_id.eq.${d.data.negocio},anio.lt.${d.data.anio}),and(anio.eq.${d.data.anio},negocio_id.neq.${d.data.negocio})`)
    .order("anio", { ascending: false }).limit(5);
  if (e1) return fallo(e1);
  const propia = base?.find((b) => b.negocio_id === d.data.negocio);
  const elegido = esquemaSupuestos.safeParse((propia ?? base?.[0])?.datos);
  const supuestos: Supuestos = elegido.success ? elegido.data : {
    ventas: Array(12).fill(0), igv_ventas: 0.18, coef_renta: 0.015, incremento: 0, meses_altos: [], productos: [],
    compras_ventas: 0, igv_compras: 0.18, prop_gravada: 1, planilla_mensual: 0, grati: 0.5, cts: 0.25, bonificacion: 0.09,
    meses_cts: [5, 11], meses_grati: [7, 12], essalud: 0, alquiler: 0, servicios: 0, igv_servicios: 0.18, credito_inicial: 0, caja_inicial: 0,
  };
  const { error } = await sb.from("pro_supuestos").insert({ negocio_id: d.data.negocio, anio: d.data.anio, datos: supuestos, actualizado_por: perfil.id });
  if (error) return error.code === "23505" ? { ok: false, error: "Ese año ya tiene pronóstico." } : fallo(error);
  updateTag(ETIQUETA_PRONOSTICO);
  return { ok: true, mensaje: elegido.success ? "Pronóstico creado con los supuestos anteriores: ajústelos." : "Pronóstico creado: escriba los supuestos." };
}
