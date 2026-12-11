"use client";

import { Printer } from "lucide-react";

export function BotonImprimir() {
  return (
    <button
      onClick={() => window.print()}
      className="flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white shadow-tarjeta hover:bg-primario-oscuro"
    >
      <Printer className="size-4" aria-hidden /> Imprimir o guardar PDF
    </button>
  );
}
