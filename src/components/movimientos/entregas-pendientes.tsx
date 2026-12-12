"use client";

import { useState, useTransition } from "react";
import { Check, HandCoins, LoaderCircle, X } from "lucide-react";
import { confirmarEntrega } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import { fechaCorta, soles } from "@/lib/utils";

export interface EntregaPendiente {
  id: number;
  fecha: string;
  importe: number;
  origen: string;
  comprobante: string | null;
  responsable: string | null;
}

/** Dinero enviado por el flujo mayor que la caja debe confirmar al recibirlo. */
export function EntregasPendientes({ entregas, puedeConfirmar }: { entregas: EntregaPendiente[]; puedeConfirmar: boolean }) {
  const [rechazando, setRechazando] = useState<number | null>(null);
  const [nota, setNota] = useState("");
  const [enCurso, setEnCurso] = useState<number | null>(null);
  const [, iniciar] = useTransition();

  function responder(id: number, aceptar: boolean) {
    setEnCurso(id);
    iniciar(async () => {
      const r = await confirmarEntrega(id, aceptar, aceptar ? undefined : nota);
      setEnCurso(null);
      if (!r.ok) return avisar(r.error, "error");
      avisar(r.mensaje ?? "Listo.");
      setRechazando(null);
      setNota("");
    });
  }

  const total = entregas.reduce((s, e) => s + e.importe, 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-acento/40 bg-aviso-suave/60">
      <header className="flex flex-wrap items-center gap-3 px-5 py-4">
        <span className="grid size-10 place-items-center rounded-xl bg-acento/20 text-aviso">
          <HandCoins className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-tinta">
            {entregas.length === 1 ? "Tienes 1 entrega por confirmar" : `Tienes ${entregas.length} entregas por confirmar`}
          </h2>
          <p className="text-sm text-tinta-2">
            {soles(total)} enviados desde el flujo mayor. Confirma cuando tengas el dinero en mano: recién ahí suma a tu caja.
          </p>
        </div>
      </header>
      <ul className="divide-y divide-acento/25 border-t border-acento/25 bg-superficie/70">
        {entregas.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="min-w-[200px] flex-1">
              <p className="cifra text-lg font-semibold text-tinta">{soles(e.importe)}</p>
              <p className="text-xs text-tinta-3">
                {fechaCorta(e.fecha)} · desde {e.origen}
                {e.comprobante ? ` · ${e.comprobante}` : ""}
              </p>
            </div>
            {puedeConfirmar &&
              (rechazando === e.id ? (
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <input
                    autoFocus
                    value={nota}
                    onChange={(ev) => setNota(ev.target.value)}
                    placeholder="¿Por qué la rechazas?"
                    className="h-10 min-w-[220px] flex-1 rounded-xl border border-borde-fuerte bg-white px-3 text-sm outline-none focus:border-primario focus:ring-4 focus:ring-primario/15"
                  />
                  <button onClick={() => responder(e.id, false)} disabled={enCurso === e.id} className="flex h-10 items-center gap-1.5 rounded-xl bg-peligro px-3 text-sm font-semibold text-white disabled:opacity-60">
                    {enCurso === e.id && <LoaderCircle className="size-4 animate-spin" />} Rechazar
                  </button>
                  <button onClick={() => setRechazando(null)} className="h-10 rounded-xl px-3 text-sm font-medium text-tinta-2 hover:bg-fondo">Cancelar</button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => setRechazando(e.id)} className="flex h-10 items-center gap-1.5 rounded-xl border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta-2 hover:bg-fondo">
                    <X className="size-4" /> No llegó
                  </button>
                  <button onClick={() => responder(e.id, true)} disabled={enCurso === e.id} className="flex h-10 items-center gap-1.5 rounded-xl bg-exito px-4 text-sm font-semibold text-white shadow-tarjeta hover:brightness-95 disabled:opacity-60">
                    {enCurso === e.id ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Recibí el dinero
                  </button>
                </div>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
