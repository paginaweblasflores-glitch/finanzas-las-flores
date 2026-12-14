"use server";

import { updateTag } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import { describirDispositivo } from "@/lib/dispositivo";
import { ETIQUETAS } from "@/lib/cache";
import { COOKIE_INICIO, INICIO } from "@/lib/inicio";
import type { Rol } from "@/lib/tipos";

const esquema = z.object({
  usuario: z.string().trim().min(1, "Selecciona tu usuario.").uuid("Selecciona tu usuario."),
  clave: z.string().min(1, "Ingresa tu contraseña.").max(100),
});

export type EstadoLogin = { error?: string; usuario?: string };

export async function iniciarSesion(_previo: EstadoLogin, datos: FormData): Promise<EstadoLogin> {
  const leido = esquema.safeParse({ usuario: datos.get("usuario"), clave: datos.get("clave") });
  if (!leido.success) {
    return { error: leido.error.issues[0]?.message ?? "Datos incompletos.", usuario: String(datos.get("usuario") ?? "") };
  }
  const { usuario, clave } = leido.data;

  const supabase = await crearClienteServidor();
  const { data: correo } = await supabase.rpc("seg_correo_de_perfil", { p_clave: usuario });
  const incorrecto = { error: "Usuario o contraseña incorrectos.", usuario };
  if (!correo) return incorrecto;

  const { data: sesion, error } = await supabase.auth.signInWithPassword({ email: correo as string, password: clave });
  if (error) return incorrecto;

  // Alerta de ingreso: desde qué equipo y red entró
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0]?.trim() || null;
  const { navegador, sistema, dispositivo } = describirDispositivo(ua);
  const [, { data: perfil }] = await Promise.all([
    supabase.rpc("seg_registrar_acceso", {
      p_ip: ip, p_navegador: navegador, p_sistema: sistema, p_dispositivo: dispositivo, p_user_agent: ua,
    }),
    supabase.from("org_perfiles").select("rol").eq("id", sesion.user.id).maybeSingle(),
  ]);
  // La campana del gerente debe mostrar este ingreso al instante
  updateTag(ETIQUETAS.accesos);

  // Directo a su primera pantalla: sin pasar por /panel, que solo redirige
  const inicio = INICIO[perfil?.rol as Rol] ?? "/panel";
  (await cookies()).set(COOKIE_INICIO, inicio, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 31536000 });
  redirect(inicio);
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  // Solo este navegador: "global" (el valor por defecto) cerraría la sesión del usuario en todos sus equipos
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
