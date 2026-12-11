"use client";

import { Fragment, useState } from "react";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import type { LineaPyg } from "@/lib/tipos";
import { cx, MESES_CORTOS, monto, porcentaje } from "@/lib/utils";

export interface DatosTablaPyg {
  lineas: LineaPyg[];
  matriz: Record<string, number[]>;
  subtotales: {
    ingresos: number[];
    utilidadBruta: number[];
    utilidadOperativa: number[];
    antesImpuesto: number[];
    utilidadNeta: number[];
  };
  detalle: Record<string, { mes: number; flujo: string; categoria: string; subcategoria: string; importe: number }[]>;
}

const SECCIONES: { grupo: LineaPyg["grupo"]; titulo: string; subtotal: keyof DatosTablaPyg["subtotales"]; nombreSubtotal: string }[] = [
  { grupo: "ingresos", titulo: "Ingresos", subtotal: "ingresos", nombreSubtotal: "Ingresos totales" },
  { grupo: "costo_ventas", titulo: "Costo de ventas", subtotal: "utilidadBruta", nombreSubtotal: "Utilidad bruta" },
  { grupo: "gasto_operativo", titulo: "Gastos operativos", subtotal: "utilidadOperativa", nombreSubtotal: "Utilidad operativa" },
  { grupo: "no_operativo", titulo: "Gastos no operativos", subtotal: "antesImpuesto", nombreSubtotal: "Utilidad antes de impuesto" },
  { grupo: "impuesto", titulo: "Impuestos", subtotal: "utilidadNeta", nombreSubtotal: "Utilidad neta" },
];

const suma = (a: number[]) => a.reduce((s, v) => s + v, 0);


function Cifra({ v, fuerte }: { v: number; fuerte?: boolean }) {
  if (Math.abs(v) < 0.005) return <span className="text-tinta-3/60">—</span>;
  return <span className={cx("cifra", v < 0 ? (fuerte ? "text-peligro" : "text-tinta-2") : fuerte ? "text-tinta" : "text-tinta")}>{v < 0 ? "−" : ""}{monto(Math.abs(v))}</span>;
}

/** `meses`: columnas a mostrar (1 a 12); por defecto el año completo. */
export function TablaPyg({ datos, meses = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }: { datos: DatosTablaPyg; meses?: number[] }) {
  const dentro = new Set(meses);
  const col = (arr: number[]) => meses.map((m) => arr[m - 1] ?? 0);
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [verCeros, setVerCeros] = useState(false);
  const totalIngresos = suma(col(datos.subtotales.ingresos));

  const alternar = (codigo: string) =>
    setAbiertas((s) => {
      const n = new Set(s);
      if (n.has(codigo)) n.delete(codigo);
      else n.add(codigo);
      return n;
    });

  const celda = "px-3 py-2.5 text-right whitespace-nowrap";
  const primera = "sticky left-0 z-[1] px-5 py-2.5 text-left";

  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-borde px-5 py-2.5 text-sm">
        <p className="text-tinta-3">Haz clic en una línea para ver de qué conceptos sale cada monto.</p>
        <button onClick={() => setVerCeros((v) => !v)} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-tinta-2 hover:bg-fondo">
          {verCeros ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {verCeros ? "Ocultar líneas en cero" : "Mostrar líneas en cero"}
        </button>
      </div>
      <div className="desplazable overflow-x-auto">
        <table className={cx("w-full text-[13px]", meses.length > 6 ? "min-w-[1200px]" : "min-w-[640px]")}>
          <thead>
            <tr className="border-b border-borde-cabecera bg-cabecera text-xs font-semibold uppercase tracking-wide text-tinta-2">
              <th className={cx(primera, "bg-cabecera min-w-[240px]")}>Concepto</th>
              {meses.map((m) => <th key={m} className="px-3 py-3 text-right">{MESES_CORTOS[m - 1]}</th>)}
              <th className="bg-primario-suave/60 px-3 py-3 text-right text-tinta-2">Total</th>
              <th className="px-3 py-3 text-right">% ingr.</th>
            </tr>
          </thead>
          <tbody>
            {SECCIONES.map((sec) => {
              const lineas = datos.lineas.filter((l) => l.grupo === sec.grupo);
              const sub = col(datos.subtotales[sec.subtotal]);
              const esUtilidad = sec.subtotal !== "ingresos";
              return (
                <Fragment key={sec.grupo}>
                  <tr>
                    <td colSpan={meses.length + 4} className="sticky left-0 bg-superficie px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-tinta-3">
                      {sec.titulo}
                    </td>
                  </tr>
                  {lineas.map((l) => {
                    const valores = col(datos.matriz[l.codigo] ?? []);
                    const t = suma(valores);
                    if (!verCeros && Math.abs(t) < 0.005) return null;
                    const detalle = datos.detalle[l.codigo] ?? [];
                    const abierta = abiertas.has(l.codigo);
                    const grupos = new Map<string, { flujo: string; meses: number[] }>();
                    for (const d of detalle) {
                      if (!dentro.has(d.mes)) continue;
                      const k = `${d.categoria} · ${d.subcategoria}`;
                      const g = grupos.get(k) ?? { flujo: d.flujo, meses: Array(12).fill(0) };
                      g.meses[d.mes - 1] += d.importe;
                      grupos.set(k, g);
                    }
                    return (
                      <Fragment key={l.codigo}>
                        <tr
                          className={cx("group border-b border-borde/60", detalle.length > 0 && "cursor-pointer hover:bg-superficie-2")}
                          onClick={() => detalle.length && alternar(l.codigo)}
                        >
                          <td className={cx(primera, "bg-superficie group-hover:bg-superficie-2")}>
                            <span className="flex items-center gap-1.5 text-tinta">
                              <ChevronRight
                                className={cx("size-3.5 shrink-0 text-tinta-3 transition", abierta && "rotate-90", !detalle.length && "invisible")}
                                aria-hidden
                              />
                              {l.nombre}
                            </span>
                          </td>
                          {valores.map((v, i) => <td key={i} className={celda}><Cifra v={v} /></td>)}
                          <td className={cx(celda, "bg-primario-suave/30 font-semibold")}><Cifra v={t} /></td>
                          <td className={cx(celda, "cifra text-tinta-3")}>{totalIngresos ? porcentaje(Math.abs(t) / totalIngresos) : "—"}</td>
                        </tr>
                        {abierta &&
                          [...grupos].sort((a, b) => Math.abs(suma(b[1].meses)) - Math.abs(suma(a[1].meses))).map(([nombre, g]) => (
                            <tr key={nombre} className="border-b border-borde/40 bg-fondo/50 text-[12px]">
                              <td className={cx(primera, "bg-fondo/95 pl-11 text-tinta-2")}>
                                {nombre}
                                <span className="ml-1.5 rounded bg-superficie px-1 py-px text-[10px] text-tinta-3 ring-1 ring-borde">{g.flujo === "mayor" ? "F. mayor" : "F. menor"}</span>
                              </td>
                              {col(g.meses).map((v, i) => <td key={i} className={celda}><Cifra v={v} /></td>)}
                              <td className={cx(celda, "font-medium")}><Cifra v={suma(g.meses)} /></td>
                              <td className={cx(celda, "cifra text-tinta-3")}>{totalIngresos ? porcentaje(Math.abs(suma(g.meses)) / totalIngresos) : "—"}</td>
                            </tr>
                          ))}
                      </Fragment>
                    );
                  })}
                  <tr className={cx("border-b-2", esUtilidad ? "border-primario/20 bg-primario-suave/50" : "border-borde bg-superficie-2")}>
                    <td className={cx(primera, "font-semibold uppercase tracking-wide text-[12px]", esUtilidad ? "bg-[#eef3fd] text-primario-oscuro" : "bg-superficie-2 text-tinta")}>
                      {sec.nombreSubtotal}
                    </td>
                    {sub.map((v, i) => <td key={i} className={cx(celda, "font-semibold")}><Cifra v={v} fuerte /></td>)}
                    <td className={cx(celda, "text-[14px] font-bold")}><Cifra v={suma(sub)} fuerte /></td>
                    <td className={cx(celda, "cifra font-semibold text-tinta-2")}>
                      {esUtilidad && totalIngresos ? porcentaje(suma(sub) / totalIngresos) : totalIngresos ? "100%" : "—"}
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
