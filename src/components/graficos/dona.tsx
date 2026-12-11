"use client";

import { useState } from "react";
import { porcentaje, soles } from "@/lib/utils";
import { SERIES } from "./comun";

export interface SegmentoDona {
  nombre: string;
  valor: number;
}

/**
 * Dona de reparto. Máximo 7 segmentos con color: el resto se agrupa en "Otros"
 * (el color sigue al orden de mayor a menor, con leyenda y porcentaje siempre visibles).
 */
export function GraficoDona({ datos, titulo, etiquetaTotal = "Total" }: { datos: SegmentoDona[]; titulo: string; etiquetaTotal?: string }) {
  const [activo, setActivo] = useState<number | null>(null);
  const ordenados = [...datos].filter((d) => d.valor > 0).sort((a, b) => b.valor - a.valor);
  const principales = ordenados.slice(0, 7);
  const resto = ordenados.slice(7).reduce((s, d) => s + d.valor, 0);
  const segmentos = resto > 0 ? [...principales, { nombre: "Otros", valor: resto }] : principales;
  const colores = segmentos.map((s, i) => (s.nombre === "Otros" && i === 7 ? "#94a3b8" : SERIES[i]));
  const total = segmentos.reduce((s, d) => s + d.valor, 0);

  const r = 70;
  const grosor = 22;
  const c = 2 * Math.PI * r;
  const brecha = segmentos.length > 1 ? 2 : 0;

  // Desplazamiento de inicio de cada segmento (suma de los anteriores)
  const largos = segmentos.map((s) => (s.valor / (total || 1)) * c);
  const inicios = largos.map((_, i) => largos.slice(0, i).reduce((a, b) => a + b, 0));

  const centro = activo !== null ? segmentos[activo] : null;

  return (
    <div className="@container">
    <figure className="flex flex-col items-center gap-5 @lg:flex-row @lg:items-center">
      <figcaption className="sr-only">{titulo}</figcaption>
      <div className="relative shrink-0">
        <svg width={180} height={180} viewBox="0 0 180 180" role="img" aria-label={titulo}>
          <circle cx={90} cy={90} r={r} fill="none" stroke="#eef2f6" strokeWidth={grosor} />
          {segmentos.map((s, i) => {
            const trazo = Math.max(largos[i] - brecha, 0.5);
            return (
              <circle
                key={s.nombre}
                cx={90}
                cy={90}
                r={r}
                fill="none"
                stroke={colores[i]}
                strokeWidth={activo === i ? grosor + 6 : grosor}
                strokeDasharray={`${trazo} ${c - trazo}`}
                strokeDashoffset={-inicios[i]}
                transform="rotate(-90 90 90)"
                onMouseEnter={() => setActivo(i)}
                onMouseLeave={() => setActivo(null)}
                style={{ transition: "stroke-width .15s" }}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div className="max-w-[110px]">
            <p className="truncate text-[11px] text-tinta-3">{centro ? centro.nombre : etiquetaTotal}</p>
            <p className="cifra text-[15px] font-semibold text-tinta">{soles(centro ? centro.valor : total)}</p>
            {centro && <p className="text-[11px] text-tinta-3">{porcentaje(centro.valor / (total || 1))}</p>}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1.5">
        {segmentos.map((s, i) => (
          <li
            key={s.nombre}
            onMouseEnter={() => setActivo(i)}
            onMouseLeave={() => setActivo(null)}
            className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm transition ${activo === i ? "bg-fondo" : ""}`}
          >
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colores[i] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-tinta-2">{s.nombre}</span>
            <span className="cifra shrink-0 text-xs text-tinta-3">{porcentaje(s.valor / (total || 1))}</span>
            <span className="cifra shrink-0 whitespace-nowrap text-right font-medium text-tinta">{soles(s.valor)}</span>
          </li>
        ))}
      </ul>
    </figure>
    </div>
  );
}
