import type { Metadata } from "next";
import Image from "next/image";
import { cacheLife } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { Suspense } from "react";
import { AvisoErrorUrl, FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Iniciar sesión" };

/** Opciones del selector: solo el cargo y un código anónimo (sin nombres ni usuarios). */
async function usuariosLogin(): Promise<{ usuarios: { clave: string; cargo: string }[]; problema?: string }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const llave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!url || !llave) return { usuarios: [], problema: "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en .env.local" };
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)) {
    return { usuarios: [], problema: `NEXT_PUBLIC_SUPABASE_URL debe ser https://<id-del-proyecto>.supabase.co (no la dirección del panel de Supabase)` };
  }
  try {
    return { usuarios: await cargosCacheados(url, llave) };
  } catch (e) {
    // El error no queda en caché: al corregir .env.local y reiniciar, vuelve a intentarlo
    const problema = e instanceof Error ? e.message : String(e);
    console.error("[login] No se pudo leer la lista de usuarios desde Supabase:", problema);
    return { usuarios: [], problema };
  }
}

async function cargosCacheados(url: string, llave: string): Promise<{ clave: string; cargo: string }[]> {
  "use cache";
  cacheLife("minutes");
  const sb = createClient(url, llave, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("seg_cargos_login");
  // Lanzar (en vez de devolver vacío) evita guardar en caché una lista vacía por un error
  if (error) throw new Error(`${error.code ?? ""} ${error.message}`.trim());
  if (!data?.length) throw new Error("La base respondió, pero no hay usuarios activos (¿se ejecutó database/02_seed.sql?)");
  return data;
}

export default async function PaginaLogin() {
  const { usuarios, problema } = await usuariosLogin();

  return (
    <main className="relative grid h-dvh place-items-center overflow-y-auto overflow-x-hidden bg-[#060d18] px-4 py-6 bajo:py-3">
      {/* Fondo: luces suaves con los colores de los 3 negocios que "abrazan" la tarjeta */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#10223b_0%,#081322_55%,#050b15_100%)]" />
        <div className="luz-a absolute -left-[12%] -top-[18%] h-[70vh] w-[70vh] rounded-full bg-[#D7263D] opacity-55 blur-[110px]" />
        <div className="luz-b absolute left-1/2 top-1/2 h-[70vh] w-[70vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1D6FD8] opacity-45 blur-[130px]" />
        <div className="luz-a absolute -bottom-[20%] -right-[10%] h-[72vh] w-[72vh] rounded-full bg-[#F08A24] opacity-50 blur-[110px] [animation-delay:-11s]" />
        {/* Brillo justo detrás de la tarjeta para que "flote" */}
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[460px] max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-[40px] bg-white/[0.06] blur-3xl" />
        {/* Viñeta para dar profundidad en los bordes */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(3,7,14,0.45)_100%)]" />
      </div>

      <section className="relative w-full max-w-[400px] overflow-hidden rounded-md border border-white/80 bg-superficie shadow-[0_30px_80px_-20px_rgba(0,0,0,0.65)] animar-aparecer">
        <header className="relative bg-lateral-2 px-8 pb-8 pt-8 text-center bajo:pb-7 bajo:pt-7">
          <div className="mx-auto grid size-16 place-items-center rounded-md bg-white shadow-tarjeta">
            <Image src="/logos/corporacion-circle.png" alt="Corporación Las Flores" width={56} height={56} priority />
          </div>
          <h1 className="mt-5 text-[22px] font-bold tracking-tight text-white">Gestión financiera</h1>
          <p className="mt-2 text-sm text-lateral-texto">Selecciona tu usuario e ingresa tu contraseña.</p>
          <div aria-hidden className="absolute inset-x-0 bottom-0 flex h-[3px]">
            <span className="flex-1 bg-[#D7263D]" />
            <span className="flex-1 bg-[#1D6FD8]" />
            <span className="flex-1 bg-[#F08A24]" />
          </div>
        </header>

        <Suspense fallback={null}>
          <AvisoErrorUrl />
        </Suspense>
        {problema && (
          <div role="alert" className="mx-8 mt-6 rounded-xl border border-peligro/30 bg-peligro-suave px-4 py-3 text-[13px] text-peligro">
            <p className="font-semibold">No se pudo cargar la lista de usuarios.</p>
            {/* El detalle técnico solo se muestra al programar en local */}
            {process.env.NODE_ENV === "development" ? (
              <p className="mt-1 break-words">{problema}. Revise .env.local, reinicie con «npm run dev» o ejecute «npm run revisar».</p>
            ) : (
              <p className="mt-1">Recargue la página en un momento. Si continúa, avise al administrador.</p>
            )}
          </div>
        )}
        <FormularioLogin usuarios={usuarios} />

        <footer className="px-8 pb-5 pt-1">
          <p className="text-center text-xs text-tinta-3">Corporación Las Flores · Las Flores · Umaru · Mamina</p>
        </footer>
      </section>
    </main>
  );
}
