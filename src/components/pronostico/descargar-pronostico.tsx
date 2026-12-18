"use client";

import { FileSpreadsheet } from "lucide-react";
import type { SeccionPronostico } from "@/lib/pronostico";
import { MESES_CORTOS } from "@/lib/utils";
import { descargar, libroExcel, type CeldaExcel } from "@/lib/xlsx";

const vacio = (v: number, unidades?: boolean): CeldaExcel => (Math.abs(v) < 0.005 ? "" : unidades ? { entero: v } : v);

/** El año en Excel: cada bloque con su título, las filas por concepto, los doce meses y el total. */
export function DescargarPronostico({ bloques, empresa, anio }: {
  bloques: { titulo: string; secciones: SeccionPronostico[] }[]; empresa: string; anio: number;
}) {
  const hay = bloques.some((b) => b.secciones.length);
  const bajar = () => {
    const titulos = Array<string>(14).fill("");
    titulos[0] = `PRONÓSTICO CONTABLE · ${empresa.toUpperCase()} · ${anio}`;
    const filas: { celdas: CeldaExcel[]; negrita?: boolean }[] = [];
    for (const b of bloques) {
      if (!b.secciones.length) continue;
      if (bloques.length > 1) filas.push({ celdas: [b.titulo.toUpperCase(), ...Array<CeldaExcel>(13).fill("")], negrita: true });
      for (const s of b.secciones) {
        filas.push({ celdas: [s.titulo.toUpperCase(), ...Array<CeldaExcel>(13).fill("")], negrita: true });
        for (const f of s.filas) {
          filas.push({ celdas: [`${f.detalle ? "    " : ""}${f.nombre}`, ...f.valores.map((v) => vacio(v, f.unidades)), vacio(f.total, f.unidades)], negrita: f.fuerte });
        }
      }
    }
    descargar(libroExcel({
      hoja: String(anio),
      titulos,
      columnas: [
        { titulo: "CONCEPTO", ancho: 42, fondo: "1F3864", letraBlanca: true },
        ...MESES_CORTOS.map((m) => ({ titulo: m.toUpperCase(), ancho: 13, fondo: "1F3864", letraBlanca: true })),
        { titulo: "TOTAL", ancho: 15, fondo: "1F3864", letraBlanca: true },
      ],
      filas,
      fijas: 1,
    }), `pronostico-contable-${empresa.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${anio}.xlsx`);
  };
  return (
    <button type="button" disabled={!hay} onClick={bajar}
      className="flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-45">
      <FileSpreadsheet className="size-4 text-exito" aria-hidden /> Descargar Excel
    </button>
  );
}
