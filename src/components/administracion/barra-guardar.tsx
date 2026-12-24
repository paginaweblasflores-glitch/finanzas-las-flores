"use client";

import { Check, CircleAlert, LoaderCircle, Undo2 } from "lucide-react";
import { startTransition, useEffect, useSyncExternalStore } from "react";
import { avisar } from "@/components/avisos";
import { Ayuda } from "@/components/ayuda";
import type { ResultadoAccion } from "@/lib/tipos";

/** Lo que pasa con las celdas de la hoja: una a medio escribir, cuántas se están guardando y cómo salió la última. */
interface Estado { escribiendo: boolean; guardando: number; ultimo: "ok" | "error" | null; deshacer: (() => Promise<ResultadoAccion>) | null }

const INICIAL: Estado = { escribiendo: false, guardando: 0, ultimo: null, deshacer: null };
let estado = INICIAL;
const oyentes = new Set<() => void>();
const poner = (c: Partial<Estado>) => { estado = { ...estado, ...c }; oyentes.forEach((f) => f()); };
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

/** La celda activa tiene (o ya no) algo sin guardar. */
export const marcarEscritura = (si: boolean) => { if (estado.escribiendo !== si) poner({ escribiendo: si }); };

/** Envuelve el guardado de una celda para que la barra lo muestre. `deshacer` vuelve a guardar el valor anterior. */
export async function conBarra(guardado: Promise<ResultadoAccion>, deshacer: (() => Promise<ResultadoAccion>) | null = null): Promise<ResultadoAccion> {
  poner({ guardando: estado.guardando + 1 });
  let ok = false;
  try {
    const r = await guardado;
    ok = r.ok;
    return r;
  } finally {
    poner({ guardando: Math.max(0, estado.guardando - 1), ultimo: ok ? "ok" : "error", ...(ok && { deshacer }) });
  }
}

/** Botón «Guardar» de las hojas de administración: guarda la celda que se está escribiendo. Siempre a la vista, al pie. */
export function BarraGuardar({ temas }: { temas: [string, string][] }) {
  const { escribiendo, guardando, ultimo, deshacer } = useSyncExternalStore(suscribir, () => estado, () => INICIAL);
  useEffect(() => () => poner({ escribiendo: false, ultimo: null, deshacer: null }), []);
  const alDeshacer = () => startTransition(async () => {
    const r = await conBarra(deshacer!());
    avisar(r.ok ? "La celda volvió a como estaba." : r.error, r.ok ? "exito" : "error");
  });
  return (
    <div className="sticky bottom-0 z-30 flex items-center gap-3 rounded-lg border border-borde-fuerte bg-[#f7f7f7] px-3 py-1.5 text-[12.5px] shadow-tarjeta">
      <button type="button" disabled={!escribiendo}
        // El foco sigue en la celda hasta el clic: al soltarla se guarda
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#1a7f43] px-4 font-semibold text-white hover:bg-[#14663a] disabled:cursor-not-allowed disabled:bg-[#d5d9de] disabled:text-tinta-3">
        Guardar
      </button>
      <span aria-live="polite" className="min-w-0">
        {escribiendo ? <span className="text-tinta-2">Cambio sin guardar</span>
          : guardando > 0 ? <span className="flex items-center gap-1.5 text-tinta-2"><LoaderCircle className="size-4 animate-spin" aria-hidden />Guardando</span>
          : ultimo === "error" ? <span className="flex items-center gap-1.5 font-medium text-peligro"><CircleAlert className="size-4" aria-hidden />No se guardó</span>
          : ultimo === "ok" ? <span className="flex items-center gap-1.5 font-medium text-exito"><Check className="size-4" aria-hidden />Guardado</span>
          : null}
      </span>
      {deshacer && !escribiendo && !guardando && (
        <button type="button" onClick={alDeshacer} className="flex h-8 items-center gap-1.5 rounded-md px-2 font-medium text-tinta-2 hover:bg-borde/60"><Undo2 className="size-4" aria-hidden />Deshacer</button>
      )}
      <span className="ml-auto"><Ayuda temas={temas} /></span>
    </div>
  );
}
