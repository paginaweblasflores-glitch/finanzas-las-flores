"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { cx } from "@/lib/utils";

interface Aviso {
  id: number;
  texto: string;
  tono: "exito" | "error";
  /** Botón del aviso, por ejemplo «Deshacer». */
  accion?: { texto: string; hacer: () => void };
}

const EVENTO = "lf-aviso";

/** Muestra un aviso breve en la esquina (confirmaciones y errores). */
export function avisar(texto: string, tono: Aviso["tono"] = "exito", accion?: Aviso["accion"]) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: { texto, tono, accion } }));
}

export function Avisos() {
  const [lista, setLista] = useState<Aviso[]>([]);

  useEffect(() => {
    const alRecibir = (e: Event) => {
      const { texto, tono, accion } = (e as CustomEvent<Omit<Aviso, "id">>).detail;
      const id = Date.now() + Math.random();
      setLista((l) => [...l, { id, texto, tono, accion }]);
      setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), accion ? 9000 : 4500);
    };
    window.addEventListener(EVENTO, alRecibir);
    return () => window.removeEventListener(EVENTO, alRecibir);
  }, []);

  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      {lista.map((a) => (
        <div
          key={a.id}
          role="status"
          className={cx(
            "pointer-events-auto flex items-start gap-3 rounded-xl border bg-superficie px-4 py-3 text-sm shadow-flotante animar-aparecer",
            a.tono === "exito" ? "border-exito/25" : "border-peligro/30",
          )}
        >
          {a.tono === "exito" ? (
            <CircleCheck className="mt-0.5 size-[18px] shrink-0 text-exito" aria-hidden />
          ) : (
            <CircleAlert className="mt-0.5 size-[18px] shrink-0 text-peligro" aria-hidden />
          )}
          <p className="flex-1 text-tinta">{a.texto}</p>
          {a.accion && (
            <button type="button" onClick={() => { setLista((l) => l.filter((x) => x.id !== a.id)); a.accion!.hacer(); }} className="shrink-0 font-semibold text-primario hover:underline">{a.accion.texto}</button>
          )}
          <button onClick={() => setLista((l) => l.filter((x) => x.id !== a.id))} aria-label="Cerrar aviso" className="text-tinta-3 hover:text-tinta">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
