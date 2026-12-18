import { Tarjeta } from "@/components/ui";
import type { FilaPronostico, SeccionPronostico } from "@/lib/pronostico";
import { cx, MESES_CORTOS, monto } from "@/lib/utils";

const cifra = (v: number, unidades?: boolean) => (Math.abs(v) < 0.005 ? "—" : unidades ? String(v) : monto(v));
const PAGADO = [["PROVEEDORES", "Proveedores"], ["PLANILLA", "Planilla"], ["SUNAT", "SUNAT"]] as const;

/** Todo el año como el consolidado del Excel: cada sección con sus filas, los doce meses y el total. */
export function TablaAnio({ secciones, etiqueta, pagado = {}, hastaMes = 0 }: {
  secciones: SeccionPronostico[]; etiqueta: string; pagado?: Record<string, number[]>; hastaMes?: number;
}) {
  const columnas = 14;
  return (
    <Tarjeta className="overflow-hidden">
      <div className="desplazable max-h-[72vh] overflow-auto">
        <table aria-label={etiqueta} className="w-full min-w-[1280px] border-separate border-spacing-0 text-[13px]">
          <thead className="sticky top-0 z-20">
            <tr>
              <th scope="col" className="sticky left-0 z-30 min-w-[250px] border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-left text-xs font-semibold">CONCEPTO</th>
              {MESES_CORTOS.map((m) => <th key={m} scope="col" className="border-b border-borde-cabecera bg-cabecera px-3 py-2.5 text-right text-xs font-semibold">{m.toUpperCase()}</th>)}
              <th scope="col" className="border-b border-borde-cabecera bg-cabecera px-4 py-2.5 text-right text-xs font-semibold">TOTAL</th>
            </tr>
          </thead>
          {secciones.map((s) => (
            <tbody key={s.clave}>
              <tr>
                <th colSpan={columnas} scope="colgroup" className="border-b border-borde bg-superficie-2 px-4 pb-1.5 pt-3 text-left text-[11px] font-bold uppercase tracking-wider text-tinta-3">
                  <span className="sticky left-4">{s.titulo}</span>
                </th>
              </tr>
              {s.filas.map((f) => <Fila key={f.nombre} f={f} final={s.clave === "caja" && f.nombre === "Caja acumulada"} />)}
            </tbody>
          ))}
          {hastaMes > 0 && (
            <tbody>
              <tr>
                <th colSpan={columnas} scope="colgroup" className="border-b border-borde bg-superficie-2 px-4 pb-1.5 pt-3 text-left text-[11px] font-bold uppercase tracking-wider text-tinta-3">
                  <span className="sticky left-4">Pagado en su flujo menor</span>
                </th>
              </tr>
              {PAGADO.map(([clave, nombre]) => {
                const v = (pagado[clave] ?? Array(12).fill(0)).map((x, i) => (i < hastaMes ? x : 0));
                return <Fila key={clave} f={{ nombre, valores: v, total: v.reduce((a, b) => a + b, 0) }} />;
              })}
            </tbody>
          )}
        </table>
      </div>
    </Tarjeta>
  );
}

function Fila({ f, final }: { f: FilaPronostico; final?: boolean }) {
  const fondo = final ? "bg-neta text-white" : "bg-superficie";
  return (
    <tr className={cx(f.fuerte ? "font-semibold text-tinta" : "text-tinta-2")}>
      <th scope="row" className={cx("sticky left-0 z-10 border-b border-borde/70 py-2 pr-3 text-left font-[inherit]", f.detalle ? "pl-8" : "pl-4", fondo)}>{f.nombre}</th>
      {f.valores.map((v, i) => <td key={i} className={cx("cifra whitespace-nowrap border-b border-borde/70 px-3 py-2 text-right", fondo, v < 0 && !final && "text-peligro")}>{cifra(v, f.unidades)}</td>)}
      <td className={cx("cifra whitespace-nowrap border-b border-borde/70 px-4 py-2 text-right font-semibold", final ? "bg-neta text-white" : "bg-superficie-2")}>{cifra(f.total, f.unidades)}</td>
    </tr>
  );
}
