"use client";

import { useState } from "react";
import { compacto, soles } from "@/lib/utils";
import { escalaY, Globo, useAncho } from "./comun";

const COLOR = { total: "#334155", sube: "#0b7a26", baja: "#c42b2c" };

/** Puente (cascada): cómo se pasa de la utilidad de un año a la del otro, rubro por rubro. */
export function GraficoPuente({ pasos, titulo, alto = 300 }: { pasos: { nombre: string; valor: number; esTotal: boolean }[]; titulo: string; alto?: number }) {
  const { ref, ancho } = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);

  const barras = pasos.reduce<{ nombre: string; valor: number; esTotal: boolean; de: number; a: number }[]>((lista, p) => {
    const previo = lista.length ? lista[lista.length - 1].a : 0;
    lista.push({ ...p, de: p.esTotal ? 0 : previo, a: p.esTotal ? p.valor : previo + p.valor });
    return lista;
  }, []);
  const extremos = barras.flatMap((b) => [b.de, b.a]);
  const { min, max, valores } = escalaY(Math.max(...extremos, 0), Math.min(...extremos, 0));

  const margen = { arriba: 22, derecha: 8, abajo: 44, izquierda: 56 };
  const w = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const h = alto - margen.arriba - margen.abajo;
  const paso = w / Math.max(1, barras.length);
  const grosor = Math.min(54, paso * 0.62);
  const y = (v: number) => margen.arriba + h - ((v - min) / (max - min || 1)) * h;
  const centro = (i: number) => margen.izquierda + paso * (i + 0.5);

  return (
    <figure className="desplazable w-full overflow-x-auto">
      <figcaption className="sr-only">{titulo}</figcaption>
      <div ref={ref} className="relative w-full min-w-[700px]" style={{ height: alto }} onMouseLeave={() => setActivo(null)}>
        {ancho > 0 && (
          <svg width={ancho} height={alto} role="img" aria-label={`${titulo}: ${pasos.map((p) => `${p.nombre} ${soles(p.valor)}`).join(", ")}`}>
            {valores.map((v) => (
              <g key={v}>
                <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#94a3b8" : "#eef2f6"} />
                <text x={margen.izquierda - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-tinta-3 text-[12px]">{compacto(v)}</text>
              </g>
            ))}
            {barras.map((b, i) => {
              const arriba = Math.min(y(b.de), y(b.a));
              const altura = Math.max(2, Math.abs(y(b.de) - y(b.a)));
              const color = b.esTotal ? COLOR.total : b.valor >= 0 ? COLOR.sube : COLOR.baja;
              const palabras = b.nombre.split(" ");
              const lineas = b.nombre.length > 10 && palabras.length > 1 ? [palabras.slice(0, Math.ceil(palabras.length / 2)).join(" "), palabras.slice(Math.ceil(palabras.length / 2)).join(" ")] : [b.nombre];
              return (
                <g key={b.nombre} onMouseEnter={() => setActivo(i)}>
                  <rect x={centro(i) - paso / 2} y={margen.arriba} width={paso} height={h} fill="transparent" />
                  {i < barras.length - 1 && <line x1={centro(i) + grosor / 2} x2={centro(i + 1) - grosor / 2} y1={y(b.a)} y2={y(b.a)} stroke="#94a3b8" />}
                  <rect x={centro(i) - grosor / 2} y={arriba} width={grosor} height={altura} rx={2} fill={color} opacity={activo === null || activo === i ? 1 : 0.55} />
                  <text x={centro(i)} y={arriba - 7} textAnchor="middle" className="cifra fill-tinta text-[12px] font-semibold">
                    {b.esTotal ? "" : b.valor > 0 ? "+" : ""}{compacto(b.valor)}
                  </text>
                  {lineas.map((t, j) => <text key={t} x={centro(i)} y={alto - 24 + j * 13} textAnchor="middle" className="fill-tinta-2 text-[12px]">{t}</text>)}
                </g>
              );
            })}
          </svg>
        )}
        {activo !== null && ancho > 0 && (
          <Globo x={centro(activo)} y={margen.arriba} ancho={ancho}>
            <p className="font-semibold text-tinta">{barras[activo].nombre}</p>
            <p className="cifra text-tinta-2">{barras[activo].esTotal ? "" : barras[activo].valor >= 0 ? "Suma " : "Resta "}{soles(barras[activo].esTotal ? barras[activo].valor : Math.abs(barras[activo].valor))}</p>
          </Globo>
        )}
      </div>
    </figure>
  );
}
