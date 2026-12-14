import { FilaPlegable } from "@/components/plegable";
import { Insignia, tabla, Tarjeta, TituloTarjeta } from "@/components/ui";
import { enSoles, pct, total, variacion, type AnioHistoria } from "@/lib/ejecutivo";
import { ratio } from "@/lib/pyg";
import type { LineaPyg } from "@/lib/tipos";
import { cx, MESES_CORTOS } from "@/lib/utils";

const FILAS = [
  ["Ingresos totales", "ingresos", "ingresos", "var(--color-ingresos)"], ["Utilidad bruta", "utilidadBruta", "costo_ventas", "var(--color-bruta)"],
  ["Utilidad operativa", "utilidadOperativa", "gasto_operativo", "var(--color-operativa)"], ["Utilidad antes de impuesto", "antesImpuesto", "no_operativo", "var(--color-antes)"],
  ["Utilidad neta", "utilidadNeta", "impuesto", "var(--color-neta-tenue)"],
] as const;

/** Todos los años con datos, en soles, y cuál fue el mejor. Al abrir una cifra se ven sus líneas. */
export function ComparativoAnios({ anios, lineas }: { anios: AnioHistoria[]; lineas: LineaPyg[] }) {
  if (anios.length < 2) return null;
  // El mejor se elige entre años completos: uno a medias no compite
  const completos = anios.filter((x) => x.completo);
  const mejor = completos.length > 1 ? completos.reduce((a, b) => (total(b.r.utilidadNeta) > total(a.r.utilidadNeta) ? b : a)) : null;
  const rango = (x: AnioHistoria) => {
    const m = x.r.mesesConDatos;
    return x.completo ? "12 meses" : m.length === 1 ? MESES_CORTOS[m[0] - 1] : `${MESES_CORTOS[m[0] - 1]} a ${MESES_CORTOS[m[m.length - 1] - 1].toLowerCase()}`;
  };
  const crece = (x: AnioHistoria, k: "ingresos" | "utilidadNeta") => {
    const d = x.ant ? variacion(total(x.r[k]), total(x.ant[k])) : null;
    return d === null ? "—" : `${d > 0 ? "+" : ""}${pct(d)}`;
  };

  return (
    <Tarjeta className="overflow-hidden">
      <TituloTarjeta
        titulo="Comparativo por año"
        descripcion={mejor ? `Mejor año completo: ${mejor.anio}, con una utilidad neta de ${enSoles(total(mejor.r.utilidadNeta))} (${pct(ratio(total(mejor.r.utilidadNeta), total(mejor.r.ingresos)))} de los ingresos)` : "En soles y como porcentaje de los ingresos de cada año"}
      />
      <div className="desplazable overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr>
              <th className={cx(tabla.th, "text-left align-top")}>En soles</th>
              {anios.map((x) => (
                <th key={x.anio} className={cx(tabla.th, "text-right align-top")}>
                  <span className="inline-flex items-center gap-2">{x === mejor && <Insignia tono="exito">Mejor año</Insignia>}<span className="text-sm">{x.anio}</span></span>
                  <span className="block font-normal text-tinta-3">{rango(x)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FILAS.map(([nombre, k, grupo, color]) => {
              const neta = k === "utilidadNeta";
              const deGrupo = lineas.filter((l) => l.grupo === grupo && anios.some((x) => Math.abs(total(x.r.lineas[l.codigo] ?? [])) >= 0.5));
              return (
                <FilaPlegable
                  key={k}
                  titulo={nombre}
                  color={color}
                  className={neta ? "bg-neta text-white hover:bg-[#1b3a66]" : undefined}
                  celdas={anios.map((x) => {
                    const v = total(x.r[k]);
                    return (
                      <td key={x.anio} className={cx(tabla.td, "font-bold", v < 0 && (neta ? "text-neta-peligro" : "text-peligro"))}>
                        {enSoles(v, false)}
                        {k !== "ingresos" && <span className={cx("block text-xs font-normal", neta ? "text-neta-tenue" : "text-tinta-3")}>{pct(ratio(v, total(x.r.ingresos)))}</span>}
                      </td>
                    );
                  })}
                  detalle={[
                    ...deGrupo.map((l) => (
                      <tr key={l.codigo} className={tabla.filaDetalle}>
                        <th scope="row" className={tabla.thDetalle}>{l.nombre}</th>
                        {anios.map((x) => <td key={x.anio} className={tabla.tdDetalle}>{enSoles(total(x.r.lineas[l.codigo] ?? []), false)}</td>)}
                      </tr>
                    )),
                  ]}
                />
              );
            })}
            {([["Crecimiento de ventas", "ingresos"], ["Crecimiento de utilidad neta", "utilidadNeta"]] as const).map(([nombre, k]) => (
              <tr key={k} className="border-b border-borde/70">
                <th scope="row" className="py-2.5 pl-10 pr-3 text-left font-medium text-tinta-2">{nombre}</th>
                {anios.map((x) => {
                  const t = crece(x, k);
                  return <td key={x.anio} className={cx("cifra px-4 py-2.5 text-right font-semibold", t === "—" ? "text-tinta-3" : t.startsWith("−") ? "text-peligro" : "text-exito")}>{t}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">El crecimiento compara los mismos meses de los dos años. El año en curso entra solo con sus meses terminados.</p>
    </Tarjeta>
  );
}
