import { cache } from "react";
import { createClient } from "@supabase/supabase-js";
import { crearClienteServidor } from "./server";

/**
 * Token de acceso de la sesión actual (leído de la cookie, una vez por petición).
 * Se usa como parte de la llave de la caché: cada usuario tiene sus propias
 * entradas y Supabase aplica RLS con ese mismo token, así que nunca se mezclan
 * datos entre usuarios. Un token falso no sirve: Supabase lo rechaza.
 */
export const tokenDeSesion = cache(async (): Promise<string> => {
  const sb = await crearClienteServidor();
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? "";
});

/** Cliente de Supabase que actúa como el usuario dueño del token (sin cookies: apto para "use cache"). */
export function clienteConToken(token: string) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
