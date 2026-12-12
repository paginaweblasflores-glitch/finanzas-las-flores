"use client";

import { useState } from "react";
import { compacto, porcentaje, soles } from "@/lib/utils";
import { escalaY, Globo, Leyenda, useAncho } from "./comun";

export interface SerieLinea {
  nombre: string;
  color: string;
  valores: (number | null)[];
  punteada?: boolean;
}

/** Franja entre dos valores por punto (rango de escenarios). */
export interface BandaLinea {
  min: (number | null)[];
  max: (number | null)[];
  nombre: string;
}

/** Líneas con cruz y globo al pasar el mouse (comparativos por mes). */
export function GraficoLineas({
  etiquetas, series, alto = 280, titulo, unidad = "soles", banda,
}: { etiquetas: string[]; series: SerieLinea[]; banda?: BandaLinea; alto?: number; titulo: string; unidad?: "soles" | "porcentaje" }) {
  const formato = unidad === "porcentaje" ? (v: number) => porcentaje(v, 0) : soles;
  const { ref, ancho } = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);

  const margen = { arriba: 12, derecha: 16, abajo: 28, izquierda: 56 };
  const todos = [...series.flatMap((s) => s.valores), ...(banda ? [...banda.min, ...banda.max] : [])].filter((v): v is number => v !== null);
  const { min, max, valores: marcas } = escalaY(Math.max(...todos, 0), Math.min(...todos, 0));
  const w = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const h = alto - margen.arriba - margen.abajo;
  const x = (i: number) => margen.izquierda + (etiquetas.length > 1 ? (i / (etiquetas.length - 1)) * w : w / 2);
  const y = (v: number) => margen.arriba + h - ((v - min) / (max - min || 1)) * h;

  const ruta = (vals: (number | null)[]) => {
    let d = "";
    let abierto = false;
    vals.forEach((v, i) => {
      if (v === null) { abierto = false; return; }
      d += `${abierto ? "L" : "M"}${x(i)},${y(v)} `;
      abierto = true;
    });
    return d;
  };

  // Con muchos puntos en poco ancho, se escribe una etiqueta de cada dos o tres
  const salto = Math.max(1, Math.ceil((etiquetas.length * 46) / Math.max(w, 1)));
  const puntosBanda = banda ? banda.min.map((v, i) => ({ i, a: v, b: banda.max[i] })).filter((q): q is { i: number; a: number; b: number } => q.a !== null && q.b !== null) : [];
  const rutaBanda = puntosBanda.length ? `M${puntosBanda.map((q) => `${x(q.i)},${y(q.b)}`).join("L")}L${[...puntosBanda].reverse().map((q) => `${x(q.i)},${y(q.a)}`).join("L")}Z` : "";

  const esFormatoMonetario = unidad === "soles";

  return (
    <figure className="w-full">
      <figcaption className="sr-only">{titulo}</figcaption>
      <div className="mb-3">
        <Leyenda items={banda ? [...series, { nombre: banda.nombre, color: "#c9d8f7" }] : series} />
      </div>
      <div
        ref={ref}
        className="relative w-full"
        style={{ height: alto }}
        onMouseLeave={() => setActivo(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left - margen.izquierda;
          const i = Math.round((px / w) * (etiquetas.length - 1));
          setActivo(Math.min(Math.max(i, 0), etiquetas.length - 1));
        }}
      >
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={titulo}>
            {marcas.map((m) => (
              <g key={m}>
                <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(m)} y2={y(m)} stroke={m === 0 ? "#cbd5e1" : "#eef2f6"} />
                <text x={margen.izquierda - 8} y={y(m)} dy="0.32em" textAnchor="end" className="fill-tinta-3 text-[11px]">
                  {esFormatoMonetario ? compacto(m) : formato(m)}
                </text>
              </g>
            ))}
            {etiquetas.map((et, i) => (
              i % salto === 0 && <text key={et + i} x={x(i)} y={alto - 8} textAnchor={i === etiquetas.length - 1 && et.length > 4 ? "end" : "middle"} className="fill-tinta-3 text-[11px]">
                {et}
              </text>
            ))}
            {rutaBanda && <path d={rutaBanda} fill="#2459d6" opacity={0.14} />}
            {activo !== null && <line x1={x(activo)} x2={x(activo)} y1={margen.arriba} y2={margen.arriba + h} stroke="#94a3b8" strokeDasharray="3 3" />}
            {series.map((s) => (
              <path key={s.nombre} d={ruta(s.valores)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.punteada ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {activo !== null &&
              series.map((s) => {
                const v = s.valores[activo];
                return v === null || v === undefined ? null : (
                  <circle key={s.nombre} cx={x(activo)} cy={y(v)} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />
                );
              })}
          </svg>
        )}
        {activo !== null && ancho > 0 && (
          <Globo x={x(activo)} y={margen.arriba} ancho={ancho}>
            <p className="mb-1 font-semibold text-tinta">{etiquetas[activo]}</p>
            {series.filter((s) => s.valores[activo] !== null && s.valores[activo] !== undefined).map((s) => (
              <p key={s.nombre} className="flex items-center justify-between gap-4 text-tinta-2">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden />
                  {s.nombre}
                </span>
                <span className="cifra font-semibold text-tinta">
                  {s.valores[activo] === null || s.valores[activo] === undefined ? "—" : formato(s.valores[activo]!)}
                </span>
              </p>
            ))}
            {banda && banda.min[activo] !== null && banda.min[activo] !== banda.max[activo] && (
              <p className="mt-1 border-t border-borde pt-1 text-tinta-3">{formato(banda.min[activo]!)} a {formato(banda.max[activo]!)}</p>
            )}
          </Globo>
        )}
      </div>
    </figure>
  );
}
