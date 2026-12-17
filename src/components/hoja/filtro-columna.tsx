"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ListFilter, Search } from "lucide-react";
import { cx } from "@/lib/utils";

interface Props {
  titulo: string;
  /** Valores distintos de la columna. Se calculan solo al abrir la lista. */
  valores: () => string[];
  /** Valores marcados; null = todos. */
  marcados: Set<string> | null;
  alCambiar: (v: Set<string> | null) => void;
  formato?: (v: string) => string;
  /** En las hojas: el título mismo abre la lista, sin flecha a la vista. */
  comoTitulo?: boolean;
}

/** Autofiltro de Excel: lista de valores con casillas. */
export function FiltroColumna({ titulo, valores: calcular, marcados, alCambiar, formato = (v) => v || "(Vacías)", comoTitulo }: Props) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [busca, setBusca] = useState("");
  const valores = useMemo(() => (pos ? calcular() : []), [pos]); // eslint-disable-line react-hooks/exhaustive-deps -- la lista se fija al abrir
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pos) return;
    const cerrar = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!boton.current?.contains(t) && !panel.current?.contains(t)) setPos(null);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPos(null);
    document.addEventListener("mousedown", cerrar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", cerrar);
      document.removeEventListener("keydown", esc);
    };
  }, [pos]);

  const visibles = busca ? valores.filter((v) => formato(v).toLowerCase().includes(busca.toLowerCase())) : valores;
  const esta = (v: string) => !marcados || marcados.has(v);
  const alternar = (v: string) => {
    const s = new Set(marcados ?? valores);
    if (s.has(v)) s.delete(v);
    else s.add(v);
    alCambiar(s.size === valores.length ? null : s);
  };

  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label={`Filtrar ${titulo}`}
        aria-expanded={Boolean(pos)}
        onClick={() => {
          if (pos) return setPos(null);
          const r = boton.current!.getBoundingClientRect();
          setBusca("");
          setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(comoTitulo ? r.left : r.right - 250, window.innerWidth - 262)) });
        }}
        className={comoTitulo ? "group/filtro flex h-full w-full items-center justify-center gap-1 px-1.5 font-bold uppercase" : cx("grid size-[18px] shrink-0 place-items-center rounded border", marcados ? "border-primario bg-primario text-white" : "border-black/25 bg-white text-[#333] hover:bg-[#eef3fd]")}
      >
        {comoTitulo ? (
          <>
            <span className="truncate">{titulo}</span>
            {/* Como en Excel: flecha del autofiltro; con filtro puesto, embudo resaltado */}
            {marcados
              ? <ListFilter className="size-[15px] shrink-0 rounded-sm bg-white p-px text-primario" aria-hidden />
              : <ChevronDown className="size-3.5 shrink-0 opacity-55 transition-opacity group-hover/filtro:opacity-100" aria-hidden />}
          </>
        ) : marcados ? <ListFilter className="size-3" aria-hidden /> : <ChevronDown className="size-3" aria-hidden />}
      </button>
      {pos && createPortal(
        <div ref={panel} style={pos} role="dialog" aria-label={`Filtro de ${titulo}`} className="fixed z-[70] w-[250px] rounded-lg border border-borde-fuerte bg-superficie text-[13px] text-tinta shadow-flotante">
          <div className="relative border-b border-borde p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-tinta-3" aria-hidden />
            <input autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label={`Buscar en ${titulo}`}
              className="h-8 w-full rounded-md border border-borde-fuerte bg-white pl-7 pr-2 outline-none focus:border-primario" />
          </div>
          <ul className="desplazable max-h-[260px] overflow-y-auto py-1">
            {!busca && (
              <li>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1 font-semibold hover:bg-superficie-2">
                  <input type="checkbox" checked={!marcados} onChange={() => alCambiar(marcados ? null : new Set())} className="size-3.5 accent-primario" /> (Seleccionar todo)
                </label>
              </li>
            )}
            {visibles.map((v) => (
              <li key={v}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1 hover:bg-superficie-2">
                  <input type="checkbox" checked={esta(v)} onChange={() => alternar(v)} className="size-3.5 shrink-0 accent-primario" />
                  <span className={cx("truncate", comoTitulo && "uppercase")}>{formato(v)}</span>
                </label>
              </li>
            ))}
            {!visibles.length && <li className="px-3 py-3 text-tinta-3">Sin resultados.</li>}
          </ul>
          <div className="flex justify-between border-t border-borde p-2">
            <button type="button" disabled={!busca || !visibles.length} onClick={() => { alCambiar(new Set(visibles)); setPos(null); }} className="rounded-md px-2.5 py-1 font-medium text-primario hover:bg-primario-suave disabled:opacity-40">
              Solo lo buscado
            </button>
            <button type="button" onClick={() => { alCambiar(null); setPos(null); }} className="rounded-md px-2.5 py-1 font-medium text-tinta-2 hover:bg-fondo">Quitar filtro</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
