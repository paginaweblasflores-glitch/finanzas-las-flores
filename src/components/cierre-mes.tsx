"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Lock } from "lucide-react";
import { avisar } from "@/components/avisos";
import { cerrarMes } from "@/lib/cierre-acciones";
import { cx, nombrePeriodo } from "@/lib/utils";

/**
 * Meses terminados que el usuario aún no cierra: el botón cierra el más antiguo,
 * después de confirmar que gerencia ya lo aprobó.
 */
export function BotonCerrarMes({ pendientes, className }: { pendientes: string[]; className?: string }) {
  const [abierto, setAbierto] = useState(false);
  if (!pendientes.length) return null;
  const periodo = pendientes[0];
  const nombre = nombrePeriodo(periodo).toLowerCase();
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title={pendientes.length > 1 ? `Faltan cerrar ${pendientes.length} meses` : undefined}
        className={cx(
          "flex h-9 items-center gap-1.5 rounded-lg bg-aviso-suave px-3 text-sm font-semibold text-aviso ring-1 ring-inset ring-aviso/30 transition hover:bg-aviso/15",
          className,
        )}
      >
        <Lock className="size-4" aria-hidden />
        Cerrar {nombre}
        {pendientes.length > 1 && <span className="rounded-full bg-aviso px-1.5 text-xs text-white">{pendientes.length}</span>}
      </button>
      {abierto && <DialogoCerrar periodo={periodo} alCerrar={() => setAbierto(false)} />}
    </>
  );
}

function DialogoCerrar({ periodo, alCerrar }: { periodo: string; alCerrar: () => void }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const nombre = nombrePeriodo(periodo);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [alCerrar]);

  const confirmar = () =>
    iniciar(async () => {
      const r = await cerrarMes(periodo);
      if (!r.ok) return avisar(r.error, "error");
      avisar(r.mensaje ?? "Mes cerrado.");
      alCerrar();
      router.refresh();
    });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4 text-left text-base font-normal normal-case tracking-normal text-tinta" role="dialog" aria-modal="true" aria-labelledby="titulo-cierre">
      <div className="absolute inset-0 bg-tinta/40" onClick={alCerrar} />
      <div className="relative w-full max-w-sm rounded-2xl bg-superficie p-6 shadow-flotante animar-aparecer">
        <span className="grid size-10 place-items-center rounded-xl bg-aviso-suave text-aviso"><Lock className="size-5" aria-hidden /></span>
        <h2 id="titulo-cierre" className="mt-3 text-lg font-semibold">Cerrar {nombre}</h2>
        <p className="mt-1 text-sm text-tinta-2">¿Gerencia ya aprobó el cierre de {nombre.toLowerCase()}? Después solo se corrige con la clave.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
          <button type="button" autoFocus disabled={pendiente} onClick={confirmar}
            className="flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white hover:bg-primario-oscuro disabled:opacity-50">
            {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <Lock className="size-4" />} Sí, cerrar el mes
          </button>
        </div>
      </div>
    </div>
  );
}
