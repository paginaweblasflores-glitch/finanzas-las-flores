"use server";

import { cookies } from "next/headers";
import { updateTag } from "next/cache";
import { z } from "zod";
import { COOKIE_NEGOCIO, obtenerSesion } from "@/lib/sesion";
import { ETIQUETAS } from "@/lib/cache";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Guarda el negocio elegido en el selector de la barra lateral. */
export async function elegirNegocio(codigo: string) {
  await obtenerSesion();
  const valor = z.string().regex(/^[a-z0-9-]{1,40}$/).safeParse(codigo);
  (await cookies()).set(COOKIE_NEGOCIO, valor.success ? valor.data : "todos", {
    path: "/", sameSite: "lax", httpOnly: true, maxAge: 60 * 60 * 24 * 180,
  });
  updateTag(ETIQUETAS.movimientos);
}

/**
 * Notificaciones abiertas (clic) o «marcar todo como leído»: dejan de aparecer.
 * Los ingresos al sistema se marcan como vistos para gerencia; lo demás se guarda por usuario.
 */
export async function descartarNotificaciones(claves: string[]) {
  const perfil = await obtenerSesion();
  const validas = z.array(z.string().regex(/^[a-z]+-\d{1,18}$/)).max(200).safeParse(claves);
  if (!validas.success || !validas.data.length) return;
  const sb = await crearClienteServidor();

  const accesos = validas.data.filter((c) => c.startsWith("acceso-")).map((c) => Number(c.slice(7)));
  if (accesos.length && perfil.rol === "gerente") {
    await sb.from("seg_accesos").update({ visto: true }).in("id", accesos);
    updateTag(ETIQUETAS.accesos);
  }
  const otras = validas.data.filter((c) => !c.startsWith("acceso-"));
  if (otras.length) {
    const { error } = await sb
      .from("org_notificaciones_vistas")
      .upsert(otras.map((clave) => ({ perfil_id: perfil.id, clave })), { onConflict: "perfil_id,clave", ignoreDuplicates: true });
    if (error) console.error("[notificaciones] guardar vistas:", error.message);
    updateTag(ETIQUETAS.notificaciones);
  }
}

/** Gerencia marca como vistas las alertas de ingreso. */
export async function marcarAccesosVistos() {
  const perfil = await obtenerSesion();
  if (perfil.rol !== "gerente") return;
  const sb = await crearClienteServidor();
  await sb.from("seg_accesos").update({ visto: true }).eq("visto", false);
  updateTag(ETIQUETAS.accesos);
}
