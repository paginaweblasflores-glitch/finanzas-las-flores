"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, HandCoins, LoaderCircle } from "lucide-react";
import { confirmarEntrega } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import { cx, fechaCorta, soles } from "@/lib/utils";

export interface EntregaPendiente {
  id: number;
  fecha: string;
  importe: number;
  origen: string;
  comprobante: string | null;
}

/**
 * Dinero enviado por el flujo mayor que la caja confirma al recibirlo. Es un botón pequeño en la barra de la hoja:
 * el detalle se abre solo si se pulsa (o desde el aviso de la campana), para no quitarle espacio al registro.
 */
export function EntregasPendientes({ entregas, abiertoAlInicio = false }: { entregas: EntregaPendiente[]; abiertoAlInicio?: boolean }) {
  const [abierto, setAbierto] = useState(abiertoAlInicio);
  const [rechazando, setRechazando] = useState<number | null>(null);
  const [nota, setNota] = useState("");
  const [enCurso, setEnCurso] = useState<number | null>(null);
  const [, iniciar] = useTransition();
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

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

  const boton = "flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold disabled:opacity-60";

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        aria-expanded={abierto}
        aria-haspopup="dialog"
        onClick={() => setAbierto((v) => !v)}
        className={cx("flex h-9 items-center gap-2 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-superficie-2", abierto && "bg-superficie-2")}
      >
        <HandCoins className="size-4 text-aviso" aria-hidden />
        Por confirmar
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-aviso-suave px-1.5 text-xs font-bold text-aviso">{entregas.length}</span>
      </button>

      {abierto && (
        <div role="dialog" aria-label="Entregas por confirmar" className="fixed inset-x-4 z-40 mt-1.5 rounded-xl border border-borde-fuerte bg-superficie shadow-flotante animar-aparecer sm:absolute sm:inset-x-auto sm:right-0 sm:w-[350px]">
          <p className="border-b border-borde px-4 py-2.5 text-[13px] text-tinta-2">Confirme cuando tenga el dinero en mano: recién ahí suma a su caja.</p>
          <ul className="desplazable max-h-[50vh] divide-y divide-borde overflow-y-auto">
            {entregas.map((e) => (
              <li key={e.id} className="px-4 py-3">
                <p className="cifra font-semibold text-tinta">{soles(e.importe)}</p>
                <p className="text-xs text-tinta-3">{fechaCorta(e.fecha)} · desde {e.origen}{e.comprobante ? ` · ${e.comprobante}` : ""}</p>
                {rechazando === e.id ? (
                  <div className="mt-2.5 space-y-2">
                    <input
                      autoFocus
                      aria-label="Motivo"
                      value={nota}
                      onChange={(ev) => setNota(ev.target.value)}
                      placeholder="¿Qué pasó con el dinero?"
                      className="h-9 w-full rounded-lg border border-borde-fuerte bg-white px-3 text-sm outline-none focus:border-primario focus:ring-4 focus:ring-primario/15"
                    />
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setRechazando(null)} className={cx(boton, "flex-1 border border-borde-fuerte text-tinta-2 hover:bg-fondo")}>Volver</button>
                      <button type="button" onClick={() => responder(e.id, false)} disabled={enCurso === e.id} className={cx(boton, "flex-1 bg-peligro text-white")}>
                        {enCurso === e.id && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Rechazar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => { setNota(""); setRechazando(e.id); }} disabled={enCurso === e.id} className={cx(boton, "flex-1 border border-borde-fuerte text-tinta-2 hover:bg-fondo")}>No llegó</button>
                    <button type="button" onClick={() => responder(e.id, true)} disabled={enCurso === e.id} className={cx(boton, "flex-1 bg-exito text-white hover:brightness-95")}>
                      {enCurso === e.id ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />} Lo recibí
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
