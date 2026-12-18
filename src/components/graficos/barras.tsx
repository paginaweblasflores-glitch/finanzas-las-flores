"use client";

import { useState } from "react";
import { compacto } from "@/lib/utils";
import { escalaY, Globo, Leyenda, useAncho } from "./comun";

export interface SerieBarras { nombre: string; color: string; valores: number[] }

/** Barras verticales, una o dos series por etiqueta, con una marca opcional (la meta) sobre cada grupo. */
export function GraficoBarras({ etiquetas, series, marca, formato, titulo, alto = 260 }: {
  etiquetas: string[]; series: SerieBarras[]; marca?: SerieBarras; formato: (v: number) => string; titulo: string; alto?: number;
}) {
  const { ref, ancho } = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);
  const todas = marca ? [...series, marca] : series;
  const margen = { arriba: 12, derecha: 8, abajo: 28, izquierda: 56 };
  const { max, valores: marcas } = escalaY(Math.max(0, ...todas.flatMap((s) => s.valores)));
  const w = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const h = alto - margen.arriba - margen.abajo;
  const paso = w / Math.max(1, etiquetas.length);
  const grupo = Math.min(paso * 0.68, 34 * series.length);
  const barra = (grupo - 2 * (series.length - 1)) / series.length;
  const y = (v: number) => margen.arriba + h - (v / (max || 1)) * h;
  const centro = (i: number) => margen.izquierda + paso * (i + 0.5);
  const salto = Math.max(1, Math.ceil(34 / paso));

  return (
    <figure className="w-full">
      <figcaption className="sr-only">{titulo}</figcaption>
      {todas.length > 1 && <div className="mb-3"><Leyenda items={todas} /></div>}
      <div ref={ref} className="relative w-full" style={{ height: alto }} onMouseLeave={() => setActivo(null)}
        onMouseMove={(e) => {
          const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - margen.izquierda) / paso);
          setActivo(i >= 0 && i < etiquetas.length ? i : null);
        }}>
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={titulo}>
            {activo !== null && <rect x={margen.izquierda + paso * activo} y={margen.arriba} width={paso} height={h} fill="#eef2f6" />}
            {marcas.map((m) => (
              <g key={m}>
                <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(m)} y2={y(m)} stroke={m === 0 ? "#cbd5e1" : "#e2e8f0"} />
                <text x={margen.izquierda - 8} y={y(m)} dy="0.32em" textAnchor="end" className="fill-tinta-3 text-[12px]">{compacto(m)}</text>
              </g>
            ))}
            {etiquetas.map((et, i) => (
              <g key={et}>
                {series.map((s, k) => {
                  const altura = y(0) - y(s.valores[i] ?? 0);
                  if (altura <= 0) return null;
                  const r = Math.min(4, barra / 2, altura);
                  const x = centro(i) - grupo / 2 + k * (barra + 2);
                  return <path key={s.nombre} fill={s.color} d={`M${x},${y(0)}v${-(altura - r)}q0,${-r} ${r},${-r}h${barra - 2 * r}q${r},0 ${r},${r}v${altura - r}z`} />;
                })}
                {marca && marca.valores[i] > 0 && (
                  <line x1={centro(i) - grupo / 2 - 4} x2={centro(i) + grupo / 2 + 4} y1={y(marca.valores[i])} y2={y(marca.valores[i])} stroke={marca.color} strokeWidth={2.5} />
                )}
                {i % salto === 0 && <text x={centro(i)} y={alto - 8} textAnchor="middle" className="fill-tinta-3 text-[12px]">{et}</text>}
              </g>
            ))}
          </svg>
        )}
        {activo !== null && ancho > 0 && (
          <Globo x={centro(activo)} y={margen.arriba} ancho={ancho}>
            <p className="mb-1 font-semibold text-tinta">{etiquetas[activo]}</p>
            {todas.filter((s) => s.valores[activo]).map((s) => (
              <p key={s.nombre} className="flex items-center justify-between gap-4 text-tinta-2">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-[2px]" style={{ background: s.color }} aria-hidden />{s.nombre}</span>
                <span className="cifra font-semibold text-tinta">{formato(s.valores[activo])}</span>
              </p>
            ))}
          </Globo>
        )}
      </div>
    </figure>
  );
}
