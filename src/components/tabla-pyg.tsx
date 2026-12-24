"use client";

import { Fragment, useState } from "react";
import { ChevronRight, FoldVertical, UnfoldVertical } from "lucide-react";
import type { LineaPyg } from "@/lib/tipos";
import { cx, MESES, MESES_CORTOS, monto, porcentaje } from "@/lib/utils";
import { marcarCorrido } from "@/lib/use-corrido";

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

/** Las cinco cifras que se leen primero. `resta`: lo que se descuenta para llegar a cada utilidad. */
const SECCIONES: { grupo: LineaPyg["grupo"]; subtotal: keyof DatosTablaPyg["subtotales"]; nombre: string; color: string; resta?: string }[] = [
  { grupo: "ingresos", subtotal: "ingresos", nombre: "Ingresos totales", color: "bg-ingresos" },
  { grupo: "costo_ventas", subtotal: "utilidadBruta", nombre: "Utilidad bruta", color: "bg-bruta", resta: "Costo de ventas" },
  { grupo: "gasto_operativo", subtotal: "utilidadOperativa", nombre: "Utilidad operativa", color: "bg-operativa", resta: "Gastos operativos" },
  { grupo: "no_operativo", subtotal: "antesImpuesto", nombre: "Utilidad antes de impuesto", color: "bg-antes", resta: "Gastos no operativos" },
  { grupo: "impuesto", subtotal: "utilidadNeta", nombre: "Utilidad neta", color: "bg-neta", resta: "Impuestos" },
];

/** Con sus dos decimales, como en el Excel. */
function Cifra({ v, fuerte, oscura }: { v: number; fuerte?: boolean; oscura?: boolean }) {
  if (Math.abs(v) < 0.005) return <span className="text-tinta-3/60">—</span>;
  return <span className={cx("cifra", v < 0 && fuerte && (oscura ? "text-neta-peligro" : "text-peligro"))}>{v < 0 ? "−" : ""}{monto(Math.abs(v))}</span>;
}

/**
 * Estado de resultados en tres niveles: solo los cinco totales a la vista; al hacer clic en uno se abren sus líneas,
 * y en cada línea, los conceptos de donde sale. `meses`: columnas a mostrar (1 a 12).
 * `suman`: los que entran en el total. `enCurso`: el mes que todavía no termina. `parciales`: meses con ventas sin gastos, o al revés.
 */
export function TablaPyg({ datos, meses, suman, enCurso, parciales }: { datos: DatosTablaPyg; meses: number[]; suman: number[]; enCurso: number | null; parciales: number[] }) {
  const dentro = new Set(meses);
  const col = (arr: number[]) => meses.map((m) => arr[m - 1] ?? 0);
  const enTotal = new Set(suman);
  /** Suma de una fila, sin el mes en curso. */
  const suma = (fila: number[]) => fila.reduce((s, v, i) => (enTotal.has(meses[i]) ? s + v : s), 0);
  const aparte = enCurso !== null && dentro.has(enCurso) && !enTotal.has(enCurso);
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set());
  const ingresos = col(datos.subtotales.ingresos);
  const totalIngresos = suma(ingresos);

  const alternar = (clave: string) =>
    setAbiertas((s) => {
      const n = new Set(s);
      if (n.has(clave)) n.delete(clave);
      else n.add(clave);
      return n;
    });
  const todos = SECCIONES.map((s) => s.grupo as string);
  const algunaAbierta = todos.some((g) => abiertas.has(g));

  const celda = "px-1.5 text-right whitespace-nowrap";
  const primera = "fija-fin sticky left-0 z-[1] text-left";
  const pct = (v: number, base: number) => (base ? `${v < 0 ? "−" : ""}${porcentaje(Math.abs(v) / base)}` : "—");

  return (
    <div>
      <div ref={marcarCorrido} className="desplazable overflow-x-auto">
        <table className={cx("w-full", meses.length > 6 ? "min-w-[1240px] text-xs" : cx("text-sm", meses.length > 1 && "min-w-[560px]"))}>
          <thead>
            <tr className="border-b border-borde-cabecera bg-cabecera text-xs font-semibold text-cabecera-letra">
              <th className={cx(primera, "fija-oscura min-w-[176px] bg-cabecera px-4 py-3")}>En soles</th>
              {meses.map((m) => <th key={m} className="px-1.5 py-3 text-right align-top">{MESES_CORTOS[m - 1]}{(m === enCurso || parciales.includes(m)) && <span className="block text-[11px] font-normal text-cabecera-tenue">{m === enCurso ? "en curso" : "parcial"}</span>}</th>)}
              <th className="bg-cabecera-total px-1.5 py-3 text-right align-top shadow-[inset_0_3px_0_var(--color-dorado)]">Total{aparte && !parciales.length && suman.length > 0 && <span className="block whitespace-nowrap text-[11px] font-normal text-cabecera-tenue">a {MESES[suman[suman.length - 1] - 1].toLowerCase()}</span>}</th>
              <th className="whitespace-nowrap py-3 pl-1.5 pr-3 text-right align-top">% ingr.</th>
            </tr>
          </thead>
          <tbody>
            {SECCIONES.map((sec) => {
              const abierta = abiertas.has(sec.grupo);
              const sub = col(datos.subtotales[sec.subtotal]);
              const t = suma(sub);
              const lineas = datos.lineas.filter((l) => l.grupo === sec.grupo && col(datos.matriz[l.codigo] ?? []).some((v) => Math.abs(v) >= 0.005));
              const grupo = meses.map((_, i) => lineas.reduce((s, l) => s + col(datos.matriz[l.codigo])[i], 0));
              const neta = sec.subtotal === "utilidadNeta";
              const fondo = neta ? "bg-neta text-neta-letra" : sec.resta ? "bg-superficie-2 text-tinta" : "bg-superficie text-tinta";
              const encima = neta ? "group-hover:bg-neta-encima" : "group-hover:bg-primario-suave";
              const tenue = neta ? "text-neta-tenue" : "text-tinta-3";
              return (
                <Fragment key={sec.grupo}>
                  <tr onClick={() => alternar(sec.grupo)} className={cx("group cursor-pointer border-b border-borde", neta && "fila-neta", fondo)}>
                    <th scope="row" className={cx(primera, fondo, "py-3 pl-4 pr-2 align-top transition-colors", encima)}>
                      <span aria-hidden className={cx("absolute inset-y-2 left-0 w-1 rounded-r-full", neta ? "bg-dorado" : sec.color)} />
                      <button type="button" aria-expanded={abierta} onClick={(e) => { e.stopPropagation(); alternar(sec.grupo); }} className="flex items-center gap-1.5 text-left text-sm font-bold">
                        <ChevronRight className={cx("size-4 shrink-0 transition-transform", tenue, abierta && "rotate-90")} aria-hidden />
                        {sec.nombre}
                      </button>
                      {sec.resta && <span className={cx("block pl-[22px] text-xs font-normal", tenue)}>% de los ingresos</span>}
                    </th>
                    {sub.map((v, i) => (
                      <td key={i} className={cx(celda, "py-3 align-top font-semibold transition-colors", encima)}>
                        <Cifra v={v} fuerte oscura={neta} />
                        {sec.resta && <span className={cx("cifra block text-xs font-normal", tenue)}>{Math.abs(v) < 0.005 ? "" : pct(v, ingresos[i])}</span>}
                      </td>
                    ))}
                    <td className={cx(celda, "py-3 align-top font-bold transition-colors", !neta && "bg-superficie-2", encima)}><Cifra v={t} fuerte oscura={neta} /></td>
                    <td className={cx("cifra py-3 pl-1.5 pr-3 text-right align-top font-semibold transition-colors", encima)}>{pct(t, totalIngresos)}</td>
                  </tr>

                  {abierta && sec.resta && (
                    <tr className="border-b border-borde/60 bg-superficie-2 font-medium text-tinta-2">
                      <th scope="row" className={cx(primera, "bg-superficie-2 py-2 pl-[38px] pr-4 font-medium")}>{sec.resta}</th>
                      {grupo.map((v, i) => <td key={i} className={cx(celda, "py-2")}><Cifra v={v} /></td>)}
                      <td className={cx(celda, "py-2")}><Cifra v={suma(grupo)} /></td>
                      <td className="cifra pl-1.5 pr-3 py-2 text-right text-tinta-3">{pct(suma(grupo), totalIngresos)}</td>
                    </tr>
                  )}

                  {abierta && lineas.map((l) => {
                    const valores = col(datos.matriz[l.codigo]);
                    const conceptos = new Map<string, { flujo: string; meses: number[] }>();
                    for (const d of datos.detalle[l.codigo] ?? []) {
                      if (!dentro.has(d.mes)) continue;
                      // Dentro de «Proveedores» no hace falta repetir «PROVEEDORES»
                      const k = d.categoria.toLowerCase() === l.nombre.toLowerCase() ? d.subcategoria : `${d.categoria}, ${d.subcategoria}`;
                      const g = conceptos.get(k) ?? { flujo: d.flujo, meses: Array(12).fill(0) };
                      g.meses[d.mes - 1] += d.importe;
                      conceptos.set(k, g);
                    }
                    const hay = conceptos.size > 0;
                    const lineaAbierta = hay && abiertas.has(l.codigo);
                    return (
                      <Fragment key={l.codigo}>
                        <tr onClick={() => hay && alternar(l.codigo)} className={cx("group border-b border-borde/60 bg-superficie-2 text-tinta-2", hay && "cursor-pointer")}>
                          <th scope="row" className={cx(primera, "bg-superficie-2 py-2 pl-[38px] pr-4 font-normal", hay && "group-hover:bg-fondo")}>
                            {hay ? (
                              <button type="button" aria-expanded={lineaAbierta} onClick={(e) => { e.stopPropagation(); alternar(l.codigo); }} className="flex items-center gap-1.5 text-left">
                                <ChevronRight className={cx("size-3.5 shrink-0 text-tinta-3/70 transition-transform", lineaAbierta && "rotate-90")} aria-hidden />
                                {l.nombre}
                              </button>
                            ) : <span className="pl-5">{l.nombre}</span>}
                          </th>
                          {valores.map((v, i) => <td key={i} className={cx(celda, "py-2", hay && "group-hover:bg-fondo")}><Cifra v={v} /></td>)}
                          <td className={cx(celda, "py-2 font-medium", hay && "group-hover:bg-fondo")}><Cifra v={suma(valores)} /></td>
                          <td className={cx("cifra pl-1.5 pr-3 py-2 text-right text-tinta-3", hay && "group-hover:bg-fondo")}>{pct(suma(valores), totalIngresos)}</td>
                        </tr>
                        {lineaAbierta && [...conceptos].sort((a, b) => Math.abs(suma(col(b[1].meses))) - Math.abs(suma(col(a[1].meses)))).map(([nombre, g]) => (
                          <tr key={nombre} className="border-b border-borde/40 bg-fondo text-xs text-tinta-2">
                            <th scope="row" className={cx(primera, "bg-fondo py-1.5 pl-[64px] pr-4 font-normal")}>
                              {nombre} <span className="whitespace-nowrap text-tinta-3">({g.flujo === "mayor" ? "flujo mayor" : "flujo menor"})</span>
                            </th>
                            {col(g.meses).map((v, i) => <td key={i} className={cx(celda, "py-1.5")}><Cifra v={v} /></td>)}
                            <td className={cx(celda, "py-1.5")}><Cifra v={suma(col(g.meses))} /></td>
                            <td className="cifra pl-1.5 pr-3 py-1.5 text-right text-tinta-3">{pct(suma(col(g.meses)), totalIngresos)}</td>
                          </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-4 px-3 py-2">
        <p className="pl-1 text-xs text-tinta-3">{aparte && `${MESES[enCurso - 1]} no ha terminado: se muestra, pero entra en el total recién cuando cierre.`}</p>
        <button type="button" onClick={() => setAbiertas(algunaAbierta ? new Set() : new Set(todos))} className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-tinta-3 hover:bg-fondo hover:text-tinta-2">
          {algunaAbierta ? <FoldVertical className="size-4" aria-hidden /> : <UnfoldVertical className="size-4" aria-hidden />}
          {algunaAbierta ? "Ver solo los totales" : "Ver el detalle"}
        </button>
      </div>
    </div>
  );
}
