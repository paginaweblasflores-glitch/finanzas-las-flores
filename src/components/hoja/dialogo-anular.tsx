"use client";

import { useEffect, useState, useTransition } from "react";
import { Ban, LoaderCircle } from "lucide-react";
import { anularFila } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import type { FilaHoja } from "@/lib/hojas";
import { monto } from "@/lib/utils";

const campo = "h-11 w-full rounded-xl border border-borde-fuerte bg-white px-3.5 outline-none focus:border-primario focus:ring-4 focus:ring-primario/15";

/** Anular pide el motivo y, en un mes finalizado, la contraseña. La fila queda tachada en la hoja y en el historial de gerencia. */
export function DialogoAnular({ fila, conClave, alCerrar, alAnular }: { fila: FilaHoja; conClave: boolean; alCerrar: () => void; alAnular: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [clave, setClave] = useState("");
  const [pedir, setPedir] = useState(conClave);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [alCerrar]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-anular">
      <div className="absolute inset-0 bg-tinta/40" onClick={alCerrar} />
      <form
        className="relative w-full max-w-md rounded-2xl bg-superficie p-6 shadow-flotante animar-aparecer"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            const r = await anularFila(fila.id, motivo, pedir ? clave : null);
            if (!r.ok) { if (r.clave) setPedir(true); setError(r.error); setClave(""); return; }
            avisar(r.mensaje ?? "Anulado.");
            alAnular();
          });
        }}
      >
        <h2 id="titulo-anular" className="text-lg font-semibold">Anular la fila</h2>
        <p className="mt-1 text-sm text-tinta-2">
          <b className="uppercase">{[fila.concepto, fila.detalle1].filter(Boolean).join(" · ")}</b>, {fila.comprobante}{fila.importe ? `, ${fila.importe < 0 ? "-" : ""}${monto(Math.abs(fila.importe))}` : ""}.
          Deja de sumar, pero queda tachada en la hoja y en el historial.
        </p>
        <label htmlFor="motivo" className="mb-1.5 mt-4 block text-sm font-medium">Motivo</label>
        <input id="motivo" autoFocus value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} className={`${campo} uppercase`} />
        {pedir && <><label htmlFor="clave-anular" className="mb-1.5 mt-4 block text-sm font-medium">Contraseña de corrección</label>
        <input id="clave-anular" type="password" inputMode="numeric" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value.replace(/\D/g, "").slice(0, 8))} className={`${campo} tracking-[0.3em]`} /></>}
        {error && <p role="alert" className="mt-3 text-sm font-medium text-peligro">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
          <button type="submit" disabled={pendiente || motivo.trim().length < 3 || (pedir && clave.length < 4)} className="flex h-10 items-center gap-2 rounded-xl bg-peligro px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50">
            {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <Ban className="size-4" />} Anular
          </button>
        </div>
      </form>
    </div>
  );
}
