"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";

export default function ErrorApp({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-borde bg-superficie p-8 text-center shadow-tarjeta">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-peligro-suave text-peligro">
        <TriangleAlert className="size-6" />
      </span>
      <h1 className="mt-4 text-lg font-semibold">No se pudo cargar esta sección</h1>
      <p className="mt-1 text-sm text-tinta-2">Revisa tu conexión a internet e intenta de nuevo. Si continúa, avisa a gerencia.</p>
      <button onClick={reset} className="mx-auto mt-5 flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white">
        <RotateCcw className="size-4" /> Reintentar
      </button>
    </div>
  );
}
