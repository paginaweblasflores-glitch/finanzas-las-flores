"use server";

import { updateTag } from "next/cache";
import { ETIQUETAS } from "@/lib/cache";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";
import { nombrePeriodo } from "@/lib/utils";

/** Cada quien cierra su mes ya terminado, después de que gerencia lo aprobó en reunión. */
export async function cerrarMes(periodo: string): Promise<ResultadoAccion> {
  await obtenerSesion();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) return { ok: false, error: "Mes no válido." };
  const [anio, mes] = periodo.split("-").map(Number);
  const { data, error } = await (await crearClienteServidor()).rpc("cie_cerrar_mes", { p_anio: anio, p_mes: mes });
  if (error) {
    console.error("[cierre] cerrar mes:", error.message);
    return { ok: false, error: "No se pudo cerrar el mes. Intente de nuevo." };
  }
  if (data) return { ok: false, error: data as string };
  updateTag(ETIQUETAS.catalogos);
  updateTag(ETIQUETAS.notificaciones);
  return { ok: true, mensaje: `${nombrePeriodo(periodo)} cerrado.` };
}
