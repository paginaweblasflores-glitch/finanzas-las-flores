import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { leerPerfil } from "@/lib/cache";
import { INICIO } from "@/lib/inicio";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { Perfil, Rol } from "@/lib/tipos";

/** Usuario con sesión y su perfil. Si no hay sesión, envía al login. */
export const obtenerSesion = cache(async (): Promise<Perfil> => {
  // Datos privados y dependientes de la hora (vence el token, fecha de Lima): siempre en tiempo de petición
  await io();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");

  // Perfil desde la caché del servidor (no consulta la base en cada clic)
  const perfil = await leerPerfil(id);
  if (!perfil) redirect("/login?error=perfil");
  return perfil;
});

// ---------------------------------------------------------------------
// Permisos por módulo (la seguridad real está en la base con RLS)
// ---------------------------------------------------------------------
export type Modulo =
  | "flujo-mayor" | "flujo-menor" | "bancos" | "resumen" | "perfil"
  | "indicadores" | "estado-resultados" | "ratios" | "pronostico" | "pronostico-contable" | "caja-bancos" | "historial" | "seguridad" | "configuracion" | "ventas" | "planillas" | "historicos" | "score-card";

// "historicos" (Detalle histórico) está oculto para todos: para reactivarlo, agregarlo aquí y en el menú de marco-app
const PERMISOS: Record<Rol, Modulo[]> = {
  // Gerencia no usa los módulos de trabajo de las contadoras: ve todo consolidado en los suyos
  gerente: ["indicadores", "estado-resultados", "resumen", "ratios", "pronostico", "pronostico-contable", "caja-bancos", "ventas", "score-card", "planillas", "historial", "seguridad", "configuracion", "perfil"],
  flujo_mayor: ["flujo-mayor", "bancos", "resumen", "perfil"],
  flujo_menor: ["flujo-menor", "resumen", "pronostico-contable", "perfil"],
  administracion: ["ventas", "score-card", "planillas", "perfil"],
};

export { INICIO };

/** Gerencia solo supervisa: ve todo, pero no registra, edita, anula ni confirma movimientos. */
export function soloLectura(rol: Rol): boolean {
  return rol === "gerente";
}

export function puede(rol: Rol, modulo: Modulo): boolean {
  return PERMISOS[rol].includes(modulo);
}

/** Corta la página si el rol no tiene acceso. */
export async function exigirModulo(modulo: Modulo): Promise<Perfil> {
  const perfil = await obtenerSesion();
  if (!puede(perfil.rol, modulo)) redirect(INICIO[perfil.rol]);
  return perfil;
}

export const NOMBRE_ROL: Record<Rol, string> = {
  gerente: "Gerencia general",
  flujo_mayor: "Gerencia financiera",
  flujo_menor: "Contabilidad",
  administracion: "Administración",
};
