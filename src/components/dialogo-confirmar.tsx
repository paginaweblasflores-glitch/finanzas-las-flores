"use client";

import { Trash2 } from "lucide-react";
import { useEffect } from "react";

/** Confirmación de algo que no se puede deshacer. El foco empieza en «Cancelar». */
export function DialogoConfirmar({ titulo, detalle, accion, alCerrar, alAceptar }: { titulo: string; detalle: string; accion: string; alCerrar: () => void; alAceptar: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") alCerrar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [alCerrar]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="titulo-confirmar" aria-describedby="detalle-confirmar">
      <div className="absolute inset-0 bg-tinta/40" onClick={alCerrar} />
      <div className="animar-aparecer relative w-full max-w-md rounded-2xl bg-superficie p-6 shadow-flotante">
        <h2 id="titulo-confirmar" className="text-lg font-semibold">{titulo}</h2>
        <p id="detalle-confirmar" className="mt-1 text-sm text-tinta-2">{detalle}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={alCerrar} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
          <button type="button" onClick={alAceptar} className="flex h-10 items-center gap-2 rounded-xl bg-peligro px-4 text-sm font-semibold text-white hover:brightness-95"><Trash2 className="size-4" aria-hidden /> {accion}</button>
        </div>
      </div>
    </div>
  );
}
