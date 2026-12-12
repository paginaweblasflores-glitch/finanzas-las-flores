"use client";

import { useRouter } from "next/navigation";
import { Desplegable, type OpcionDesplegable } from "@/components/desplegable";

/** Lista desplegable cuyas opciones llevan a otra vista de la misma pantalla. El valor de cada opción es la ruta. */
export function SelectorRuta({ etiqueta, valor, opciones, className }: { etiqueta: string; valor: string; opciones: OpcionDesplegable[]; className?: string }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm font-medium text-tinta-2">
      {etiqueta}
      <Desplegable
        aria-label={etiqueta}
        valor={valor}
        alCambiar={(v) => router.push(v, { scroll: false })}
        opciones={opciones}
        className={className ?? "h-10 min-w-[190px] rounded-xl border border-borde-fuerte bg-white px-3 text-sm font-semibold text-tinta"}
      />
    </label>
  );
}
