"use client";

import { Fragment, useState } from "react";
import { ChevronRight } from "lucide-react";
import { cx, monto } from "@/lib/utils";

export interface GrupoDinero {
  titulo: string;
  moneda: "S/" | "US$";
  cuentas: { id: number; nombre: string; inicio: number; movimiento: number }[];
}

const cifra = (v: number) => `${v < -0.005 ? "−" : ""}${monto(Math.abs(v))}`;
const suma = (c: GrupoDinero["cuentas"], k: "inicio" | "movimiento") => c.reduce((s, x) => s + x[k], 0);

/** Cuánto dinero hay y dónde, al cierre de las fechas elegidas. Cada grupo se abre para ver sus cuentas. */
export function DineroPorCuenta({ grupos, al }: { grupos: GrupoDinero[]; al: string }) {
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set());
  const alternar = (t: string) => setAbiertos((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; });
  const soles = grupos.filter((g) => g.moneda === "S/").flatMap((g) => g.cuentas);

  const th = "border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-xs font-semibold text-tinta";
  const td = "cifra whitespace-nowrap px-4 text-right";
  const cifras = (c: GrupoDinero["cuentas"], moneda: string, alto: string, fuerte = false, oscura = false) => {
    const rojo = oscura ? "text-neta-peligro" : "text-peligro";
    const i = suma(c, "inicio");
    const m = suma(c, "movimiento");
    return (
      <>
        <td className={cx(td, alto, "max-sm:hidden", !oscura && "text-tinta-2")}>{cifra(i)}</td>
        <td className={cx(td, alto, "max-sm:hidden", m < -0.005 ? rojo : m > 0.005 ? (oscura ? "text-[#8ce0a3]" : "text-exito") : !oscura && "text-tinta-3")}>{Math.abs(m) < 0.005 ? "—" : `${m > 0 ? "+" : ""}${cifra(m)}`}</td>
        <td className={cx(td, alto, fuerte && "font-semibold", i + m < -0.005 && rojo)}>{moneda} {cifra(i + m)}</td>
      </>
    );
  };

  return (
    <section className="overflow-hidden rounded-xl border border-borde bg-superficie shadow-tarjeta">
      <h2 className="px-4 py-3 text-base font-bold">Dinero en cuentas <span className="ml-1 font-normal text-tinta-3">{al}</span></h2>
      <div className="desplazable overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr><th className={cx(th, "text-left")}>Cuenta</th><th className={cx(th, "text-right max-sm:hidden")}>Saldo anterior</th><th className={cx(th, "text-right max-sm:hidden")}>Movimiento</th><th className={cx(th, "text-right")}>Saldo</th></tr>
          </thead>
          <tbody>
            {grupos.map((g) => {
              const abierto = abiertos.has(g.titulo);
              return (
                <Fragment key={g.titulo}>
                  <tr onClick={() => alternar(g.titulo)} className="group cursor-pointer border-b border-borde/70 hover:bg-superficie-2">
                    <th scope="row" className="px-4 py-2 text-left font-medium">
                      <button type="button" aria-expanded={abierto} onClick={(e) => { e.stopPropagation(); alternar(g.titulo); }} className="flex items-center gap-1.5">
                        <ChevronRight className={cx("size-4 text-tinta-3/70 transition-transform", abierto && "rotate-90")} aria-hidden />{g.titulo}
                      </button>
                    </th>
                    {cifras(g.cuentas, g.moneda, "py-2", true)}
                  </tr>
                  {abierto && g.cuentas.map((c) => (
                    <tr key={c.id} className="border-b border-borde/50 bg-superficie-2 text-sm text-tinta-2">
                      <th scope="row" className="py-1.5 pl-[38px] pr-4 text-left font-normal">{c.nombre}</th>
                      {cifras([c], g.moneda, "py-1.5")}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-neta font-bold text-white"><th scope="row" className="px-4 py-2.5 text-left">Total en soles</th>{cifras(soles, "S/", "py-3", true, true)}</tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
