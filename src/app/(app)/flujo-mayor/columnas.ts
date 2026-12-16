"use server";

/** Columnas de bancos de la hoja del flujo mayor: cada una es una cuenta. Todo pasa por funciones de la base (database/24). */
import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETAS } from "@/lib/cache";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { ResultadoAccion } from "@/lib/tipos";

async function puede(): Promise<boolean> {
  const perfil = await obtenerSesion();
  return perfil.rol === "flujo_mayor" || perfil.rol === "gerente";
}

async function llamar(funcion: string, args: Record<string, unknown>): Promise<ResultadoAccion> {
  if (!(await puede())) return { ok: false, error: "Su usuario no puede cambiar las columnas." };
  const { data, error } = await (await crearClienteServidor()).rpc(funcion, args);
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return { ok: false, error: "Falta ejecutar database/24_columnas_bancos.sql en la base de datos." };
    console.error(`[columnas] ${funcion}:`, error.code, error.message);
    return { ok: false, error: "No se pudo guardar. Inténtelo de nuevo." };
  }
  const r = data as { error?: string } | null;
  if (r?.error) return { ok: false, error: r.error };
  updateTag(ETIQUETAS.catalogos);
  updateTag(ETIQUETAS.movimientos);
  updateTag(ETIQUETAS.notificaciones);
  return { ok: true };
}

const nombre = z.string().trim().min(2, "Escriba el nombre (de 2 a 40 letras).").max(40, "Use un nombre más corto (40 letras).");
const id = z.number().int().positive();

export async function crearColumna(datos: { nombre: string; moneda: "PEN" | "USD"; negocioId: number; saldo: string; despues?: number }): Promise<ResultadoAccion> {
  const d = z.object({ nombre, moneda: z.enum(["PEN", "USD"]), negocioId: id, saldo: z.string().max(20), despues: id.optional() }).safeParse(datos);
  if (!d.success) return { ok: false, error: d.error.issues[0]?.message ?? "Datos incompletos." };
  const texto = d.data.saldo.replace(/S\/|US\$|\s/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const saldo = texto ? Number(texto) : 0;
  if (!Number.isFinite(saldo)) return { ok: false, error: "Escriba el saldo inicial solo con números, por ejemplo 1,500.00." };
  return llamar("fin_crear_columna", { p_nombre: d.data.nombre, p_moneda: d.data.moneda, p_negocio: d.data.negocioId, p_saldo: saldo, p_despues: d.data.despues ?? null });
}

export async function renombrarColumna(cuentaId: number, nuevo: string, antes: string): Promise<ResultadoAccion> {
  const d = z.object({ cuentaId: id, nuevo: nombre, antes: z.string().max(60) }).safeParse({ cuentaId, nuevo, antes });
  if (!d.success) return { ok: false, error: d.error.issues[0]?.message ?? "Datos incompletos." };
  return llamar("fin_renombrar_columna", { p_id: d.data.cuentaId, p_nombre: d.data.nuevo, p_antes: d.data.antes });
}

export async function quitarColumna(cuentaId: number, antes: string): Promise<ResultadoAccion> {
  const d = z.object({ cuentaId: id, antes: z.string().max(60) }).safeParse({ cuentaId, antes });
  if (!d.success) return { ok: false, error: "Datos incompletos." };
  return llamar("fin_quitar_columna", { p_id: d.data.cuentaId, p_antes: d.data.antes });
}
