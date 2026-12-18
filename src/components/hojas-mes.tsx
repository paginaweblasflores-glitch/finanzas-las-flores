"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Desplegable } from "@/components/desplegable";
import { cx, MESES } from "@/lib/utils";

/** `meses`: la dirección de cada mes, desde enero; si el año está en curso, solo hasta el mes actual. */
export interface PestanasHoja { anio: number; anios: { valor: string; texto: string }[]; rutaAnio: string; todo: string; meses: string[] }

/** El año y los meses al pie, como las hojas de un libro de Excel. `mes`: 1 a 12, null es todo el año y 0 ninguno. */
export function HojasMes({ mes, anio, anios, rutaAnio, todo, meses }: PestanasHoja & { mes: number | null }) {
  const router = useRouter();
  const nav = useRef<HTMLElement>(null);
  // La hoja elegida siempre a la vista, aunque sea de fin de año
  useEffect(() => {
    const mostrar = () => {
      const n = nav.current;
      const activa = n?.querySelector<HTMLElement>("[aria-current=page]");
      if (n && activa) n.scrollLeft = activa.offsetLeft - n.clientWidth + activa.offsetWidth + 16;
    };
    mostrar();
    // La letra puede llegar después y ensanchar las pestañas
    document.fonts.ready.then(mostrar);
  }, [mes, anio]);
  const hoja = (texto: string, url: string, activa: boolean) => (
    <Link key={texto} href={url} scroll={false} aria-current={activa ? "page" : undefined}
      className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition", activa ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
      {texto}
    </Link>
  );
  return (
    <div className="flex items-end border-t border-[#b5b5b5] bg-[#e6e6e6] pl-2 pt-1 text-[12px]">
      <Desplegable aria-label="Año" valor={rutaAnio} alCambiar={(v) => router.push(v, { scroll: false })} opciones={anios}
        className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
      <nav ref={nav} aria-label={`Meses de ${anio}`} className="desplazable relative flex min-w-0 flex-1 items-end gap-px overflow-x-auto pr-2">
        {hoja("TODO EL AÑO", todo, mes === null)}
        {meses.map((url, k) => hoja(MESES[k].toUpperCase(), url, mes === k + 1))}
      </nav>
    </div>
  );
}
