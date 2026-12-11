"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export { COLOR_EGRESO, COLOR_INGRESO, SERIES } from "./paleta";

/** Ancho del contenedor para dibujar el SVG a su tamaño real. */
export function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new ResizeObserver(([e]) => setAncho(Math.floor(e.contentRect.width)));
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return { ref, ancho };
}

/** Escala "bonita" para el eje Y. */
export function escalaY(maximo: number, minimo = 0, marcas = 4) {
  const rango = Math.max(maximo - Math.min(minimo, 0), 1);
  const paso0 = rango / marcas;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const norm = paso0 / mag;
  const paso = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const min = Math.min(0, Math.floor(minimo / paso) * paso);
  const max = Math.max(paso, Math.ceil(maximo / paso) * paso);
  const valores: number[] = [];
  for (let v = min; v <= max + paso / 2; v += paso) valores.push(Math.round(v * 100) / 100);
  return { min, max, valores };
}

export function Leyenda({ items }: { items: { nombre: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-tinta-2">
      {items.map((i) => (
        <li key={i.nombre} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          {i.nombre}
        </li>
      ))}
    </ul>
  );
}

export function Globo({ x, y, ancho, children }: { x: number; y: number; ancho: number; children: ReactNode }) {
  const izquierda = x > ancho - 200;
  return (
    <div
      className="pointer-events-none absolute z-10 min-w-[160px] rounded-xl border border-borde bg-superficie px-3 py-2 text-xs shadow-flotante"
      style={{ left: izquierda ? undefined : x + 12, right: izquierda ? ancho - x + 12 : undefined, top: Math.max(0, y - 10) }}
    >
      {children}
    </div>
  );
}
