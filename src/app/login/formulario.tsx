"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, LogIn, UserRound } from "lucide-react";
import { iniciarSesion, type EstadoLogin } from "./actions";

interface Props {
  usuarios: { clave: string; cargo: string }[];
}

export function FormularioLogin({ usuarios }: Props) {
  const [estado, accion, enviando] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});
  const [ver, setVer] = useState(false);

  return (
    <form action={accion} className="space-y-4 px-8 pb-5 pt-7 bajo:pt-6">
      <div>
        <label htmlFor="usuario" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-tinta">
          <UserRound className="size-4 text-tinta-3" aria-hidden /> Usuario
        </label>
        <div className="relative">
          <select
            id="usuario"
            name="usuario"
            required
            defaultValue={estado.usuario ?? ""}
            className="h-12 w-full appearance-none rounded-md border border-borde-fuerte bg-white pl-4 pr-10 text-[15px] text-tinta outline-none transition focus:border-primario focus:ring-4 focus:ring-primario/15 invalid:text-tinta-3"
          >
            {/* Solo se ve en el campo cerrado; no aparece dentro de la lista */}
            <option value="" disabled hidden>
              Selecciona tu usuario…
            </option>
            {usuarios.map((u) => (
              <option key={u.clave} value={u.clave}>
                {u.cargo}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-tinta-3" aria-hidden />
        </div>
      </div>

      <div>
        <label htmlFor="clave" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-tinta">
          <LockKeyhole className="size-4 text-tinta-3" aria-hidden /> Contraseña
        </label>
        <div className="relative">
          <input
            id="clave"
            name="clave"
            type={ver ? "text" : "password"}
            required
            autoComplete="current-password"
            placeholder="Ingresa tu contraseña"
            className="h-12 w-full rounded-md border border-borde-fuerte bg-white pl-4 pr-12 text-[15px] text-tinta outline-none transition placeholder:text-tinta-3 focus:border-primario focus:ring-4 focus:ring-primario/15"
          />
          <button
            type="button"
            onClick={() => setVer((v) => !v)}
            aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-tinta-3 transition hover:bg-fondo hover:text-tinta"
          >
            {ver ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
          </button>
        </div>
      </div>

      {estado.error && (
        <p role="alert" className="flex items-start gap-2 rounded-md bg-peligro-suave px-3.5 py-2.5 text-sm text-peligro">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="!mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primario text-[15px] font-semibold text-white shadow-tarjeta transition hover:bg-primario-oscuro disabled:opacity-70"
      >
        {enviando ? <LoaderCircle className="size-5 animate-spin" /> : <LogIn className="size-5" />}
        {enviando ? "Ingresando…" : "Iniciar sesión"}
      </button>
    </form>
  );
}

/** Aviso cuando el sistema devolvió al login por un problema (ej. ?error=perfil). */
export function AvisoErrorUrl() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return (
    <p role="alert" className="mx-8 mt-6 bajo:mt-4 flex items-start gap-2 rounded-md bg-aviso-suave px-3.5 py-2.5 text-sm text-tinta">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
      {error === "perfil"
        ? "Tu contraseña es correcta, pero no se pudo cargar tu perfil. Avisa a gerencia (permisos de la base de datos)."
        : "Vuelve a iniciar sesión."}
    </p>
  );
}
