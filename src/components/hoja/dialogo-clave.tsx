"use client";

import { useEffect, useState, useTransition } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { verificarClave } from "@/app/(app)/movimientos/actions";
import type { ResultadoAccion } from "@/lib/tipos";

/** Contraseña para corregir un mes finalizado. La entrega gerencia. */
export function DialogoClave({ alCerrar, alAceptar, titulo = "Editar celda", verificar = verificarClave }: {
  alCerrar: () => void;
  alAceptar: (clave: string) => void;
  titulo?: string;
  verificar?: (clave: string) => Promise<ResultadoAccion>;
}) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [alCerrar]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 text-left text-base font-normal normal-case tracking-normal text-tinta" role="dialog" aria-modal="true" aria-labelledby="titulo-clave">
      <div className="absolute inset-0 bg-tinta/40" onClick={alCerrar} />
      <form
        className="relative w-full max-w-sm rounded-2xl bg-superficie p-6 shadow-flotante animar-aparecer"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await verificar(clave);
            if (!r.ok) { setError(r.error); setClave(""); return; }
            alAceptar(clave);
          });
        }}
      >
        <h2 id="titulo-clave" className="text-lg font-semibold">{titulo}</h2>
        <label htmlFor="clave-mes" className="mb-1.5 mt-1 block text-sm text-tinta-2">Escriba la contraseña para corregir.</label>
        <input id="clave-mes" type="password" inputMode="numeric" autoComplete="off" autoFocus value={clave} onChange={(e) => setClave(e.target.value.replace(/\D/g, "").slice(0, 8))}
          className="h-11 w-full rounded-xl border border-borde-fuerte bg-white px-3.5 tracking-[0.3em] outline-none focus:border-primario focus:ring-4 focus:ring-primario/15" />
        {error && <p role="alert" className="mt-3 text-sm font-medium text-peligro">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
          <button type="submit" disabled={pendiente || clave.length < 4} className="flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white hover:bg-primario-oscuro disabled:opacity-50">
            {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <KeyRound className="size-4" />} Aceptar
          </button>
        </div>
      </form>
    </div>
  );
}
