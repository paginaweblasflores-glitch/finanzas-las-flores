"use client";

import { useState } from "react";
import { compacto, soles } from "@/lib/utils";
import { escalaY, Globo, Leyenda, useAncho } from "./comun";

export interface SerieBarras {
  nombre: string;
  color: string;
  valores: number[];
}

/** Barras agrupadas por periodo (p. ej. ingresos vs egresos), con globo al pasar el mouse. */
export function GraficoBarras({
  etiquetas, series, alto = 280, titulo,
}: { etiquetas: string[]; series: SerieBarras[]; alto?: number; titulo: string }) {
  const { ref, ancho } = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);

  const margen = { arriba: 12, derecha: 8, abajo: 28, izquierda: 56 };
  const todos = series.flatMap((s) => s.valores);
  const { min, max, valores: marcas } = escalaY(Math.max(...todos, 0), Math.min(...todos, 0));
  const w = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const h = alto - margen.arriba - margen.abajo;
  const y = (v: number) => margen.arriba + h - ((v - min) / (max - min || 1)) * h;
  const grupo = w / Math.max(etiquetas.length, 1);
  const separacion = 2;
  const anchoBarra = Math.max(Math.min((grupo * 0.7 - separacion * (series.length - 1)) / series.length, 36), 2);
  const anchoGrupo = anchoBarra * series.length + separacion * (series.length - 1);
  // Cada nombre corto (Ene, Feb…) ocupa ~22 px: con 30 px por nombre caben los 12 meses; en pantallas angostas se saltean
  const saltoEtiqueta = Math.ceil(etiquetas.length / Math.max(Math.floor(w / 30), 1));

  if (!todos.some((v) => v !== 0)) {
    return (
      <div className="grid place-items-center rounded-xl border border-dashed border-borde text-sm text-tinta-3" style={{ height: alto }}>
        Aún no hay movimientos en este periodo.
      </div>
    );
  }

  return (
    <figure className="w-full">
      <figcaption className="sr-only">{titulo}</figcaption>
      <div className="mb-3">
        <Leyenda items={series} />
      </div>
      <div ref={ref} className="relative w-full" style={{ height: alto }} onMouseLeave={() => setActivo(null)}>
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={titulo}>
            {marcas.map((m) => (
              <g key={m}>
                <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(m)} y2={y(m)} stroke={m === 0 ? "#cbd5e1" : "#eef2f6"} />
                <text x={margen.izquierda - 8} y={y(m)} dy="0.32em" textAnchor="end" className="fill-tinta-3 text-[11px]">
                  {compacto(m)}
                </text>
              </g>
            ))}
            {etiquetas.map((et, i) => {
              const x0 = margen.izquierda + grupo * i + (grupo - anchoGrupo) / 2;
              return (
                <g key={et + i}>
                  {activo === i && <rect x={margen.izquierda + grupo * i} y={margen.arriba} width={grupo} height={h} fill="#f1f5fb" />}
                  {series.map((s, j) => {
                    const v = s.valores[i] ?? 0;
                    const y1 = y(Math.max(v, 0));
                    const alturaBarra = Math.abs(y(v) - y(0));
                    const r = Math.min(4, anchoBarra / 2, alturaBarra);
                    const x = x0 + j * (anchoBarra + separacion);
                    // Esquinas redondeadas solo en el extremo del dato
                    const d = v >= 0
                      ? `M${x},${y(0)} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + anchoBarra - r} Q${x + anchoBarra},${y1} ${x + anchoBarra},${y1 + r} V${y(0)} Z`
                      : `M${x},${y(0)} V${y(v) - r} Q${x},${y(v)} ${x + r},${y(v)} H${x + anchoBarra - r} Q${x + anchoBarra},${y(v)} ${x + anchoBarra},${y(v) - r} V${y(0)} Z`;
                    return alturaBarra > 0.5 ? <path key={s.nombre} d={d} fill={s.color} /> : null;
                  })}
                  {i % saltoEtiqueta === 0 && (
                    <text x={margen.izquierda + grupo * i + grupo / 2} y={alto - 8} textAnchor="middle" className="fill-tinta-3 text-[11px]">
                      {et}
                    </text>
                  )}
                  <rect
                    x={margen.izquierda + grupo * i}
                    y={0}
                    width={grupo}
                    height={alto}
                    fill="transparent"
                    onMouseEnter={() => setActivo(i)}
                    onTouchStart={() => setActivo(i)}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {activo !== null && ancho > 0 && (
          <Globo x={margen.izquierda + grupo * activo + grupo / 2} y={margen.arriba} ancho={ancho}>
            <p className="mb-1 font-semibold text-tinta">{etiquetas[activo]}</p>
            {series.map((s) => (
              <p key={s.nombre} className="flex items-center justify-between gap-4 text-tinta-2">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[2px]" style={{ background: s.color }} aria-hidden />
                  {s.nombre}
                </span>
                <span className="cifra font-semibold text-tinta">{soles(s.valores[activo] ?? 0)}</span>
              </p>
            ))}
          </Globo>
        )}
      </div>
    </figure>
  );
}
