"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cx } from "@/lib/utils";

/**
 * Regla de todo el sistema: primero lo importante, el detalle a un clic.
 * Como máximo dos niveles; se pueden abrir varios a la vez; título y flecha abren por igual.
 */

/** Fila de tabla con su detalle oculto debajo. `celdas`: el resto de columnas; `detalle`: más filas `<tr>`. */
export function FilaPlegable({
  titulo, nota, celdas, detalle, color, abierta: inicial = false, className, fuerte = true, oscura = false,
}: {
  titulo: ReactNode; nota?: ReactNode; celdas: ReactNode; detalle?: ReactNode; color?: string; abierta?: boolean; className?: string; fuerte?: boolean;
  /** Fila de resultado: petróleo profundo con línea dorada, que se aclara al pasar el mouse. */
  oscura?: boolean;
}) {
  const [abierta, setAbierta] = useState(inicial);
  const hay = !!detalle;
  return (
    <>
      <tr onClick={() => hay && setAbierta(!abierta)} className={cx("group border-b border-borde transition-colors", hay && "cursor-pointer", oscura ? "fila-neta bg-neta text-neta-letra hover:bg-neta-encima" : hay && "hover:bg-superficie-2", className)}>
        <th scope="row" className="relative py-3 pl-4 pr-3 text-left align-top font-normal">
          {color && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r-full" style={{ background: color }} />}
          {hay ? (
            <button type="button" aria-expanded={abierta} onClick={(e) => { e.stopPropagation(); setAbierta(!abierta); }} className={cx("flex items-start gap-2 text-left", fuerte && "font-semibold")}>
              <ChevronRight className={cx("mt-0.5 size-4 shrink-0 opacity-60 transition-transform group-hover:opacity-100", abierta && "rotate-90")} aria-hidden />
              <span>{titulo}{nota && <span className="block text-xs font-normal text-tinta-3">{nota}</span>}</span>
            </button>
          ) : (
            <span className={cx("block pl-6", fuerte && "font-semibold")}>{titulo}{nota && <span className="block text-xs font-normal text-tinta-3">{nota}</span>}</span>
          )}
        </th>
        {celdas}
      </tr>
      {abierta && detalle}
    </>
  );
}

/** Tarjeta cerrada por defecto: el título dice qué hay dentro. Al imprimir sale completa. */
export function SeccionPlegable({
  titulo, descripcion, children, abierta: inicial = false, dentro = false,
}: {
  titulo: string; descripcion?: ReactNode; children: ReactNode; abierta?: boolean;
  /** Va dentro de otra tarjeta: sin borde ni sombra propios. */
  dentro?: boolean;
}) {
  const [abierta, setAbierta] = useState(inicial);
  return (
    <section className={cx(dentro ? "border-t border-borde" : "overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta")}>
      <h2>
        <button type="button" aria-expanded={abierta} onClick={() => setAbierta(!abierta)} className={cx("flex w-full items-center justify-between gap-4 px-5 text-left transition-colors hover:bg-superficie-2", dentro ? "py-3" : "py-4")}>
          <span className="min-w-0">
            <span className={cx("block text-tinta", dentro ? "text-sm font-semibold" : "text-base font-bold")}>{titulo}</span>
            {descripcion && <span className="mt-0.5 block text-sm text-tinta-3">{descripcion}</span>}
          </span>
          <span className="no-imprimir flex shrink-0 items-center gap-1 text-sm font-semibold text-primario">
            {abierta ? "Ocultar" : "Ver"}
            <ChevronDown className={cx("size-4 transition-transform", abierta && "rotate-180")} aria-hidden />
          </span>
        </button>
      </h2>
      <div className={cx("border-t border-borde", !abierta && "hidden print:block")}>{children}</div>
    </section>
  );
}
