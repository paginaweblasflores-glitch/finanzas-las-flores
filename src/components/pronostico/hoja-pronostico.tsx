"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsDownUp, ChevronsUpDown, Minus, Plus } from "lucide-react";
import { Desplegable } from "@/components/desplegable";
import type { Comparado, DetalleHoja, GrupoHoja } from "@/lib/hoja-pronostico";
import type { FilaPronostico } from "@/lib/pronostico";
import { cx, MESES, MESES_CORTOS, monto } from "@/lib/utils";

const borde = "border-b border-r border-[#b5b5b5]";
const cabecera = "sticky top-0 z-20 h-9 bg-[#1f3864] px-3 font-bold text-white";
const cifra = (v: number, unidades?: boolean) => (Math.abs(v) < 0.005 ? "—" : unidades ? String(v) : monto(v));

export interface PestanasHoja { anio: number; anios: { valor: string; texto: string }[]; rutaAnio: string; todo: string; meses: string[] }

/**
 * El pronóstico como una hoja de Excel: solo los totales a la vista, el detalle se abre con «+»
 * y los meses van abajo como hojas. Sirve para un mes o para todo el año.
 */
export function HojaPronostico({ titulo, grupos, pie = [], mes, anio, comparado, pestanas }: {
  titulo: string; grupos: GrupoHoja[]; pie?: FilaPronostico[]; mes: number | null; anio: number; comparado?: Comparado; pestanas?: PestanasHoja;
}) {
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const [concepto, setConcepto] = useState("");
  const i = mes ? mes - 1 : 0;
  const elegido = grupos.some((g) => g.clave === concepto) ? concepto : "";
  // En un mes no van los renglones sin monto, ni los trabajadores, que ya salen junto al nombre
  const deMes = (filas: DetalleHoja[]) => (mes ? filas.filter((f) => f.valores[i] !== 0 && !f.unidades) : filas);
  const visibles = grupos.filter((g) => (elegido ? g.clave === elegido : !mes || g.valores[i] !== 0 || deMes(g.detalle).length > 0));
  const conDetalle = visibles.filter((g) => deMes(g.detalle).length).map((g) => g.clave);
  const todoAbierto = conDetalle.length > 0 && conDetalle.every((c) => abiertos.includes(c));
  const alternar = (c: string) => setAbiertos((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]));
  const columnas = mes ? 2 : 14;

  const celdas = (f: { valores: number[]; total: number; unidades?: boolean }, clase: string, oscura = false) => {
    const vs = mes ? [f.valores[i]] : [...f.valores, f.total];
    return vs.map((v, k) => <td key={k} className={cx(borde, "cifra whitespace-nowrap px-3 text-right", clase, v < 0 && !oscura && "text-peligro", !mes && k === 12 && "font-bold")}>{cifra(v, f.unidades)}</td>);
  };

  return (
    <section aria-label={titulo} className="overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#b5b5b5] px-3 py-2">
        <h2 className="mr-auto text-sm font-bold uppercase text-tinta">{titulo}</h2>
        <Desplegable aria-label="Concepto" valor={elegido} alCambiar={setConcepto}
          opciones={[{ valor: "", texto: "Todos los conceptos" }, ...grupos.map((g) => ({ valor: g.clave, texto: g.nombre }))]}
          className="h-8 w-[250px] rounded border border-[#b5b5b5] bg-white px-2 text-[12.5px] font-semibold" />
        <button type="button" disabled={!conDetalle.length} onClick={() => setAbiertos(todoAbierto ? [] : conDetalle)}
          className="flex h-8 items-center gap-1.5 rounded border border-[#b5b5b5] bg-white px-2.5 text-[12.5px] font-semibold text-tinta hover:bg-fondo disabled:opacity-45">
          {todoAbierto ? <ChevronsDownUp className="size-4" aria-hidden /> : <ChevronsUpDown className="size-4" aria-hidden />}{todoAbierto ? "Cerrar detalle" : "Abrir detalle"}
        </button>
      </div>

      <div className="desplazable max-h-[68vh] overflow-auto bg-[#f3f3f3]">
        <table aria-label={titulo} className={cx("border-separate border-spacing-0 bg-white text-[13px]", mes ? "w-full max-w-[820px]" : "w-full min-w-[1420px]")}>
          <thead>
            <tr>
              <th scope="col" className={cx(borde, cabecera, "left-0 z-30 text-left", !mes && "min-w-[300px]")}>CONCEPTO</th>
              {mes
                ? <th scope="col" className={cx(borde, cabecera, "w-[170px] text-right")}>{MESES[i].toUpperCase()} {anio}</th>
                : [...MESES_CORTOS, "Total"].map((m) => <th key={m} scope="col" className={cx(borde, cabecera, "text-right")}>{m.toUpperCase()}</th>)}
            </tr>
          </thead>
          <tbody>
            {visibles.map((g) => {
              const detalle = deMes(g.detalle);
              const abierto = detalle.length > 0 && abiertos.includes(g.clave);
              const nota = mes ? g.notas?.[i] : "";
              return (
                <Fragment key={g.clave}>
                  <tr className="font-semibold text-tinta">
                    <th scope="row" className={cx(borde, "sticky left-0 z-10 bg-white p-0 text-left")}>
                      <button type="button" disabled={!detalle.length} aria-expanded={detalle.length ? abierto : undefined} onClick={() => alternar(g.clave)}
                        className="flex min-h-9 w-full items-center gap-2 px-2 py-1 text-left font-semibold enabled:hover:bg-[#eef4ff]">
                        <span className={cx("grid size-[18px] shrink-0 place-items-center rounded-sm border", detalle.length ? "border-[#8a8a8a] bg-white text-tinta" : "invisible")} aria-hidden>
                          {abierto ? <Minus className="size-3" /> : <Plus className="size-3" />}
                        </span>
                        <span>{g.nombre}{nota && <span className="font-normal text-tinta-3"> ({nota.replace(/ \((\d{4})\)$/, ", dato de $1")})</span>}</span>
                      </button>
                    </th>
                    {celdas(g, "")}
                  </tr>
                  {abierto && detalle.map((f) => (
                    <tr key={f.nombre} className={cx(f.fuerte ? "font-medium text-tinta" : "text-tinta-2")}>
                      <th scope="row" className={cx(borde, "sticky left-0 z-10 h-[30px] bg-[#fafafa] pr-3 text-left font-[inherit]", f.sangria ? "pl-14" : "pl-9")}>
                        {f.nombre}{f.nota && <span className="ml-2 text-xs text-tinta-3">{f.nota}</span>}
                      </th>
                      {celdas(f, "bg-[#fafafa]")}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
            {!elegido && pie.map((f, k) => {
              const final = k === pie.length - 1;
              const fondo = final ? "bg-[#1f3864] text-white" : "bg-[#e9edf5] text-tinta";
              return (
                <tr key={f.nombre} className="font-bold">
                  <th scope="row" className={cx(borde, "sticky left-0 z-10 h-9 pl-9 pr-3 text-left", fondo)}>{f.nombre}</th>
                  {celdas(f, fondo, final)}
                </tr>
              );
            })}
            {!mes && !elegido && comparado && (
              <>
                <tr><th colSpan={columnas} scope="colgroup" className={cx(borde, "h-8 bg-[#f3f3f3] pl-9 text-left font-bold")}><span className="sticky left-9">Pagado en el flujo menor</span></th></tr>
                {comparado.map((c) => (
                  <tr key={c.nombre} className="text-tinta-2">
                    <th scope="row" className={cx(borde, "sticky left-0 z-10 h-[30px] bg-white pl-9 pr-3 text-left font-normal")}>{c.nombre}</th>
                    {celdas({ valores: c.pagado, total: c.pagado.reduce((a, b) => a + b, 0) }, "")}
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>

        {mes && !elegido && comparado && (
          <table aria-label="Comparado con el flujo menor" className="mt-3 w-full max-w-[820px] border-separate border-spacing-0 border-t border-[#b5b5b5] bg-white text-[13px]">
            <thead>
              <tr className="bg-[#1f3864] text-white">
                {["COMPARADO CON EL FLUJO MENOR", "PRONÓSTICO", "PAGADO", "DIFERENCIA"].map((t, k) => <th key={t} scope="col" className={cx(borde, "h-9 px-3 font-bold", k ? "text-right" : "pl-9 text-left")}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {comparado.map((c) => {
                const d = c.previsto[i] - c.pagado[i];
                return (
                  <tr key={c.nombre}>
                    <th scope="row" className={cx(borde, "h-[30px] pl-9 pr-3 text-left font-semibold")}>{c.nombre}</th>
                    {[c.previsto[i], c.pagado[i], d].map((v, k) => <td key={k} className={cx(borde, "cifra px-3 text-right", k === 2 && v < 0 && "text-peligro")}>{cifra(v)}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {pestanas && <Hojas mes={mes} {...pestanas} />}
    </section>
  );
}

/** El año y los meses al pie, como las hojas de un libro de Excel. */
function Hojas({ mes, anio, anios, rutaAnio, todo, meses }: PestanasHoja & { mes: number | null }) {
  const router = useRouter();
  const nav = useRef<HTMLElement>(null);
  // La hoja elegida siempre a la vista, aunque sea de fin de año
  useEffect(() => {
    const n = nav.current;
    const activa = n?.querySelector<HTMLElement>("[aria-current=page]");
    if (n && activa) n.scrollLeft = activa.offsetLeft - n.clientWidth + activa.offsetWidth + 16;
  }, [mes, anio]);
  const hoja = (texto: string, url: string, activa: boolean) => (
    <Link key={texto} href={url} scroll={false} aria-current={activa ? "page" : undefined}
      className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition", activa ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
      {texto}
    </Link>
  );
  return (
    <div className="flex items-end border-t border-[#b5b5b5] bg-[#e6e6e6] pl-2 pt-1 text-[12px]">
      <Desplegable aria-label="Año" valor={rutaAnio} alCambiar={(v) => router.push(v, { scroll: false })} opciones={anios}
        className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
      <nav ref={nav} aria-label={`Meses de ${anio}`} className="desplazable relative flex min-w-0 flex-1 items-end gap-px overflow-x-auto pr-2">
        {hoja("TODO EL AÑO", todo, mes === null)}
        {MESES.map((m, k) => hoja(m.toUpperCase(), meses[k], mes === k + 1))}
      </nav>
    </div>
  );
}
