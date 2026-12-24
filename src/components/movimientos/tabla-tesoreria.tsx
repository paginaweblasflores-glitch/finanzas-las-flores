"use client";

import { PuntoMarca } from "@/components/punto-marca";
import { TablaPaginada } from "@/components/paginacion";
import { Insignia, tabla } from "@/components/ui";
import { cx, soles } from "@/lib/utils";

/** Una fila de la consulta de Tesorería, ya con los nombres resueltos (datos, no HTML). */
export interface FilaTesoreria {
  id: number;
  fecha: string;
  cuenta: string;
  concepto: string;
  detalle: string;
  descripcion: string;
  responsable: string;
  comprobante: string;
  tipo: string;
  importe: number;
  moneda: "PEN" | "USD";
  anulado: boolean;
  pendiente: boolean;
  rechazado: boolean;
}

const td = "border-b border-borde/70 px-4 py-2.5";

/**
 * Los movimientos del mes de Tesorería. El servidor manda solo los datos y aquí se dibujan
 * las filas de la página visible: un mes con cientos de movimientos ya no pesa más de un mega.
 */
export function TablaTesoreria({ filas }: { filas: FilaTesoreria[] }) {
  const { th } = tabla;
  return (
    <TablaPaginada
      className="w-full min-w-[980px] text-sm"
      nombre="movimientos"
      encabezado={<tr>{["Fecha", "Cuenta", "Concepto", "Descripción", "Responsable", "Comprobante"].map((t) => <th key={t} className={cx(th, "text-left")}>{t}</th>)}<th className={cx(th, "text-right")}>Importe</th></tr>}
      filas={filas.map((m) => (
        <tr key={m.id} className={cx("hover:bg-superficie-2", (m.anulado || m.rechazado) && "text-tinta-3")}>
          <td className={cx(td, "whitespace-nowrap")}>{m.fecha.split("-").reverse().join("/")}</td>
          <td className={td}>{m.cuenta}</td>
          <td className={td}><PuntoMarca nombre={m.concepto} />{m.concepto}{m.detalle && <span className="text-tinta-3">, {m.detalle}</span>} {m.anulado && <Insignia tono="peligro">Anulado</Insignia>}{m.pendiente && <Insignia tono="aviso">Por confirmar</Insignia>}</td>
          <td className={td}>{m.descripcion}</td><td className={td}>{m.responsable}</td><td className={cx(td, "whitespace-nowrap")}>{m.comprobante}</td>
          <td className={cx(td, "cifra whitespace-nowrap text-right font-semibold", m.anulado ? "line-through" : m.tipo === "egreso" ? "text-peligro" : m.tipo === "ingreso" ? "text-exito" : "")}>
            {m.tipo === "egreso" ? "−" : ""}{soles(m.importe, m.moneda)}
          </td>
        </tr>
      ))}
    />
  );
}
