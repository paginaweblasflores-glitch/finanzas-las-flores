"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { LoaderCircle, Lock, LockOpen } from "lucide-react";
import { avisar } from "@/components/avisos";
import { abrirConfiguracion } from "./actions";

/** La configuración se ve siempre, pero se cambia solo después de escribir la clave de corrección (15 minutos). */
export function Candado({ abiertaHasta, children }: { abiertaHasta: string | null; children: ReactNode }) {
  const [hasta, setHasta] = useState(abiertaHasta);
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const abierta = hasta !== null;

  // Se vuelve a cerrar sola
  useEffect(() => {
    if (!hasta) return;
    const t = setTimeout(() => setHasta(null), Math.max(0, Date.parse(hasta) - Date.now()));
    return () => clearTimeout(t);
  }, [hasta]);

  return (
    <div className="space-y-4">
      {abierta ? (
        <p className="flex items-center gap-2 rounded-xl border border-exito/30 bg-exito-suave px-4 py-3 text-sm text-exito">
          <LockOpen className="size-4 shrink-0" aria-hidden /> Puede hacer cambios hasta las {new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", hour: "2-digit", minute: "2-digit" }).format(new Date(hasta))}
        </p>
      ) : (
        <form
          className="flex flex-wrap items-center gap-3 rounded-xl border border-borde-fuerte bg-superficie px-4 py-3 shadow-tarjeta"
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              const r = await abrirConfiguracion(clave);
              setClave("");
              if (!r.ok) return setError(r.error);
              setError(null);
              setHasta(new Date(Date.now() + 15 * 60_000).toISOString());
              avisar("Configuración abierta por 15 minutos.");
            });
          }}
        >
          <Lock className="size-4 shrink-0 text-tinta-3" aria-hidden />
          <label htmlFor="clave-config" className="text-sm font-medium">Para hacer cambios, escriba su clave de corrección</label>
          <input id="clave-config" type="password" inputMode="numeric" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value.replace(/\D/g, "").slice(0, 8))}
            className="h-10 w-32 rounded-xl border border-borde-fuerte bg-white px-3 text-center tracking-[0.3em] outline-none focus:border-primario focus:ring-4 focus:ring-primario/15" />
          <button type="submit" disabled={pendiente || clave.length < 4} className="flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white disabled:opacity-50">
            {pendiente && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Abrir
          </button>
          {error && <p role="alert" className="w-full text-sm font-medium text-peligro">{error}</p>}
        </form>
      )}
      <fieldset disabled={!abierta} className="min-w-0 [&:disabled_button]:cursor-not-allowed">{children}</fieldset>
    </div>
  );
}
