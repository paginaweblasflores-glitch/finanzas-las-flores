"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/utils";

export interface OpcionMenu {
  texto: string;
  icono: ComponentType<{ className?: string }>;
  /** Atajo de teclado que hace lo mismo. */
  tecla?: string;
  /** Por qué no se puede: la opción queda apagada y lo dice. */
  impide?: string | null;
  peligro?: boolean;
  hacer: () => void;
}

/** Opciones de una fila: se abren con los tres puntos o con clic derecho, donde está el mouse. */
export function MenuFila({ x, y, titulo, opciones, alCerrar }: { x: number; y: number; titulo: string; opciones: OpcionMenu[]; alCerrar: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // Siempre entero dentro de la pantalla
  useLayoutEffect(() => {
    const r = caja.current!.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
    caja.current!.querySelector<HTMLButtonElement>("button:not([aria-disabled=true])")?.focus();
  }, [x, y]);

  useEffect(() => {
    const fuera = (e: Event) => { if (!caja.current?.contains(e.target as Node)) alCerrar(); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("scroll", fuera, true);
    window.addEventListener("resize", alCerrar);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("scroll", fuera, true);
      window.removeEventListener("resize", alCerrar);
    };
  }, [alCerrar]);

  return createPortal(
    <div ref={caja} role="menu" aria-label={titulo} style={pos}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); return alCerrar(); }
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const xs = [...caja.current!.querySelectorAll<HTMLButtonElement>("button")];
        const i = xs.indexOf(document.activeElement as HTMLButtonElement);
        xs[(i + (e.key === "ArrowDown" ? 1 : -1) + xs.length) % xs.length].focus();
      }}
      className="fixed z-[70] w-[270px] rounded-lg border border-borde-fuerte bg-superficie p-1 text-[13px] text-tinta shadow-flotante">
      <p className="truncate px-2.5 pb-1 pt-1.5 text-xs font-semibold text-tinta-3">{titulo}</p>
      {opciones.map((o) => (
        <button key={o.texto} type="button" role="menuitem" aria-disabled={Boolean(o.impide)}
          onClick={() => { if (o.impide) return; alCerrar(); o.hacer(); }}
          className={cx("flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left outline-none", o.peligro && "mt-1 border-t border-borde",
            o.impide ? "cursor-not-allowed text-tinta-3" : o.peligro ? "text-peligro hover:bg-peligro-suave focus:bg-peligro-suave" : "hover:bg-superficie-2 focus:bg-superficie-2")}>
          <o.icono className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{o.texto}</span>
            {o.impide && <span className="block text-xs">{o.impide}</span>}
          </span>
          {o.tecla && !o.impide && <kbd className="shrink-0 font-sans text-xs text-tinta-3">{o.tecla}</kbd>}
        </button>
      ))}
    </div>,
    document.body,
  );
}
