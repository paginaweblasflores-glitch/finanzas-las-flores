"use server";

import { createClient } from "@supabase/supabase-js";
import { updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETAS } from "@/lib/cache";
import { obtenerSesion } from "@/lib/sesion";
import { crearClienteServidor } from "@/lib/supabase/server";

export type EstadoClave = { ok?: boolean; error?: string; campo?: "actual" | "nueva" | "repetir" };

const esquema = z
  .object({
    actual: z.string().min(1, "Escriba su contraseña actual."),
    nueva: z
      .string()
      .min(8, "La nueva contraseña debe tener al menos 8 caracteres.")
      .max(72, "La nueva contraseña es demasiado larga (máximo 72 caracteres).")
      .regex(/[A-Za-zÁÉÍÓÚáéíóúÑñ]/, "La nueva contraseña debe tener al menos una letra.")
      .regex(/\d/, "La nueva contraseña debe tener al menos un número."),
    repetir: z.string(),
  })
  .refine((d) => d.nueva === d.repetir, { message: "La nueva contraseña no coincide en los dos campos.", path: ["repetir"] })
  .refine((d) => d.nueva !== d.actual, { message: "La nueva contraseña debe ser distinta de la actual.", path: ["nueva"] });

const esquemaCorreccion = z
  .object({
    actual: z.string().min(1, "Escriba su clave actual.").max(8),
    nueva: z.string().regex(/^\d{4,8}$/, "La nueva clave debe tener de 4 a 8 números."),
    repetir: z.string(),
  })
  .refine((d) => d.nueva === d.repetir, { message: "La nueva clave no coincide en los dos campos.", path: ["repetir"] });

/** Clave que se pide para corregir o anular. La base la compara y la guarda cifrada; al quinto error se bloquea 10 minutos. */
export async function cambiarClaveCorreccion(_: EstadoClave, datos: FormData): Promise<EstadoClave> {
  await obtenerSesion();
  const leido = esquemaCorreccion.safeParse({ actual: datos.get("actual"), nueva: datos.get("nueva"), repetir: datos.get("repetir") });
  if (!leido.success) {
    const p = leido.error.issues[0];
    return { error: p?.message ?? "Revise los datos.", campo: (p?.path[0] as EstadoClave["campo"]) ?? undefined };
  }
  const sb = await crearClienteServidor();
  const { data, error } = await sb.rpc("seg_cambiar_clave_correccion", { p_actual: leido.data.actual, p_nueva: leido.data.nueva });
  if (error) {
    console.error("[perfil] clave de corrección:", error.code);
    return { error: "No se pudo cambiar la clave. Inténtelo de nuevo." };
  }
  const r = data as { ok?: boolean; error?: string; campo?: EstadoClave["campo"] };
  if (!r.ok) return { error: r.error, campo: r.campo };
  updateTag(ETIQUETAS.accesos);
  return { ok: true };
}

/**
 * Cambio de contraseña del propio usuario.
 * - Viaja cifrada por HTTPS y solo se procesa en el servidor; Supabase la guarda con hash bcrypt (nadie puede leerla).
 * - Antes de cambiarla se comprueba la contraseña actual con un cliente aparte, sin tocar la sesión abierta.
 * - Al terminar se cierran las sesiones de los otros equipos: quien la supiera antes queda fuera.
 * - Nunca se escribe una contraseña en registros ni en mensajes de error.
 */
export async function cambiarClave(_: EstadoClave, datos: FormData): Promise<EstadoClave> {
  await obtenerSesion();
  const leido = esquema.safeParse({ actual: datos.get("actual"), nueva: datos.get("nueva"), repetir: datos.get("repetir") });
  if (!leido.success) {
    const p = leido.error.issues[0];
    return { error: p?.message ?? "Revise los datos.", campo: (p?.path[0] as EstadoClave["campo"]) ?? undefined };
  }
  const { actual, nueva } = leido.data;

  const supabase = await crearClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const correo = claims?.claims?.email as string | undefined;
  if (!correo) return { error: "Su sesión venció. Vuelva a iniciar sesión." };

  // 1) ¿La contraseña actual es correcta? (cliente aparte: no reemplaza la sesión de este navegador)
  const verificador = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: errorActual } = await verificador.auth.signInWithPassword({ email: correo, password: actual });
  if (errorActual) {
    const muchos = errorActual.status === 429;
    return {
      error: muchos ? "Demasiados intentos. Espere unos minutos y vuelva a intentarlo." : "La contraseña actual no es correcta.",
      campo: "actual",
    };
  }
  // Esa sesión de comprobación no se usa: se cierra solo ella
  await verificador.auth.signOut({ scope: "local" });

  // 2) Cambiar la contraseña de la sesión abierta
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) {
    if (error.code === "weak_password") return { error: "La nueva contraseña es muy débil. Use una más larga y difícil de adivinar.", campo: "nueva" };
    if (error.code === "same_password") return { error: "La nueva contraseña debe ser distinta de la actual.", campo: "nueva" };
    console.error("[perfil] cambio de contraseña:", error.code ?? error.status);
    return { error: "No se pudo cambiar la contraseña. Inténtelo de nuevo." };
  }

  // 3) Fuera de los demás equipos; este navegador sigue con su sesión
  await supabase.auth.signOut({ scope: "others" });
  return { ok: true };
}
