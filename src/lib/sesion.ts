import { cache } from "react";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { leerPerfil } from "@/lib/cache";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { Perfil, Rol } from "@/lib/tipos";

export const COOKIE_NEGOCIO = "lf_negocio";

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

/** Negocio que gerencia ve al entrar, mientras no elija otro en el selector. */
const NEGOCIO_INICIAL_GERENCIA = "las-flores";

/** Código del negocio elegido en el selector (null = todos). */
export async function negocioElegido(): Promise<string | null> {
  const valor = (await cookies()).get(COOKIE_NEGOCIO)?.value;
  if (!valor) return (await obtenerSesion()).rol === "gerente" ? NEGOCIO_INICIAL_GERENCIA : null;
  return valor !== "todos" ? valor : null;
}

// ---------------------------------------------------------------------
// Permisos por módulo (la seguridad real está en la base con RLS)
// ---------------------------------------------------------------------
export type Modulo =
  | "panel" | "flujo-mayor" | "flujo-menor" | "caja-bancos" | "resumen" | "estado-resultados"
  | "indicadores" | "configuracion" | "seguridad" | "perfil";

const PERMISOS: Record<Rol, Modulo[]> = {
  // Gerencia no usa los módulos de trabajo de las contadoras: ve todo consolidado en los suyos
  gerente: ["indicadores", "estado-resultados", "caja-bancos", "seguridad", "configuracion", "perfil"],
  flujo_mayor: ["panel", "flujo-mayor", "resumen", "perfil"],
  flujo_menor: ["panel", "flujo-menor", "resumen", "perfil"],
};

/** Primera pantalla de cada rol: lo más importante para su trabajo. */
export const INICIO: Record<Rol, string> = {
  gerente: "/indicadores",
  flujo_mayor: "/panel",
  flujo_menor: "/panel",
};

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
  flujo_mayor: "Flujo mayor",
  flujo_menor: "Flujo menor",
};
