"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Desplegable } from "@/components/desplegable";
import { cx, MESES } from "@/lib/utils";

/** Pestañas ENERO… DICIEMBRE al pie de la hoja, como las hojas del libro de Excel. */
export function PestanasMeses({ periodo, anios, ruta, empresa }: { periodo: string; anios: number[]; ruta: string; empresa?: string }) {
  const url = (p: string) => `${ruta}?periodo=${p}${empresa ? `&empresa=${empresa}` : ""}`;
  const router = useRouter();
  const nav = useRef<HTMLElement>(null);
  // La pestaña del mes elegido siempre a la vista, aunque sea de fin de año
  useEffect(() => {
    const n = nav.current;
    const activa = n?.querySelector<HTMLElement>("[aria-current=page]");
    if (n && activa) n.scrollLeft = activa.offsetLeft - n.clientWidth + activa.offsetWidth + 16;
  }, [periodo]);
  const anio = periodo.slice(0, 4);
  return (
    <nav ref={nav} aria-label="Meses" className="desplazable relative flex items-end gap-px overflow-x-auto border-t border-[#b5b5b5] bg-[#e6e6e6] px-2 pt-1 text-[12px]">
      <Desplegable aria-label="Año" valor={anio} alCambiar={(v) => router.push(url(`${v}-${periodo.slice(5)}`))} opciones={anios.map((a) => ({ valor: String(a), texto: String(a) }))}
        className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
      {MESES.map((m, i) => {
        const p = `${anio}-${String(i + 1).padStart(2, "0")}`;
        return (
          <Link key={m} href={url(p)} aria-current={p === periodo ? "page" : undefined}
            className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition", p === periodo ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
            {m.toUpperCase()}
          </Link>
        );
      })}
    </nav>
  );
}
