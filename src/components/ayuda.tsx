"use client";

import { CircleHelp, X } from "lucide-react";
import { useEffect, useState } from "react";

/** Botón «?»: qué se puede hacer en la hoja y cómo. Solo aparece cuando se pide. */
export function Ayuda({ temas }: { temas: [que: string, como: string][] }) {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!abierta) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierta(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [abierta]);
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} aria-label="Ayuda" title="Ayuda" className="grid size-9 shrink-0 place-items-center rounded-lg text-tinta-3 hover:bg-superficie hover:text-primario">
        <CircleHelp className="size-5" aria-hidden />
      </button>
      {abierta && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-ayuda">
          <div className="absolute inset-0 bg-tinta/40" onClick={() => setAbierta(false)} />
          <div className="animar-aparecer relative flex max-h-[85dvh] w-full max-w-xl flex-col rounded-2xl bg-superficie shadow-flotante">
            <div className="flex items-center justify-between border-b border-borde px-6 py-4">
              <h2 id="titulo-ayuda" className="text-lg font-semibold">Ayuda</h2>
              <button type="button" autoFocus onClick={() => setAbierta(false)} aria-label="Cerrar" className="grid size-9 place-items-center rounded-lg text-tinta-3 hover:bg-fondo hover:text-tinta"><X className="size-5" aria-hidden /></button>
            </div>
            <dl className="desplazable divide-y divide-borde overflow-y-auto px-6 text-sm">
              {temas.map(([que, como]) => (
                <div key={que} className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[180px_1fr]">
                  <dt className="font-semibold text-tinta">{que}</dt>
                  <dd className="text-tinta-2">{como}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </>
  );
}
