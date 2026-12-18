import { CalendarClock, HandCoins, Landmark, Scale, Wallet } from "lucide-react";
import { TarjetaKpi, Tarjeta, TituloTarjeta } from "@/components/ui";
import type { Cuota, FilaPronostico, Pronostico, SeccionPronostico } from "@/lib/pronostico";
import { cx, MESES, monto } from "@/lib/utils";

const soles = (v: number) => `S/ ${monto(v)}`;
const fecha = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Con qué concepto del flujo menor se compara lo pronosticado de cada sección. */
const COMPARA: Partial<Record<SeccionPronostico["clave"], { conceptos: string[]; texto: string; con: SeccionPronostico["clave"][] }>> = {
  compras: { conceptos: ["PROVEEDORES"], texto: "Pagado a proveedores en su flujo menor", con: ["compras", "liquidaciones"] },
  planilla: { conceptos: ["PLANILLA"], texto: "Pagado en PLANILLA en su flujo menor", con: ["planilla"] },
  impuestos: { conceptos: ["SUNAT"], texto: "Pagado en SUNAT en su flujo menor", con: ["impuestos"] },
};

/** El mes elegido: lo que toca registrar y pagar, sección por sección, y los vencimientos con su fecha. */
export function VistaMes({ p, mes, anio, cuotas, pagado, conPagado }: {
  p: Pronostico; mes: number; anio: number; cuotas: Cuota[]; pagado: Record<string, number[]>; conPagado: boolean;
}) {
  const i = mes - 1;
  const r = p.resumen;
  const delMes = cuotas.filter((c) => Number(c.vencimiento.slice(5, 7)) === mes);
  const principal = (s: SeccionPronostico) => s.filas.filter((f) => f.fuerte && !f.unidades).reduce((t, f) => t + f.valores[i], 0);
  const secciones = p.secciones.filter((s) => s.clave !== "caja" && s.clave !== "prestamos");

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TarjetaKpi etiqueta="Ventas a registrar (con IGV)" valor={soles(r.conIgv[i])} icono={HandCoins} color="exito" detalle="Cobros esperados del mes" />
        <TarjetaKpi etiqueta="Pagos del mes" valor={soles(r.egresos[i])} icono={Wallet} color="peligro" detalle="Compras, planilla, gastos, cuotas e impuestos" />
        <TarjetaKpi etiqueta="Saldo del mes" valor={soles(r.saldo[i])} icono={Scale} color={r.saldo[i] < 0 ? "peligro" : "primario"} detalle="Cobros menos pagos" />
        <TarjetaKpi etiqueta={`Caja acumulada a ${MESES[i].toLowerCase()}`} valor={soles(r.acumulada[i])} icono={Landmark} color={r.acumulada[i] < 0 ? "peligro" : "aqua"} detalle={`Desde enero ${anio}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {secciones.map((s) => {
          const comp = COMPARA[s.clave];
          const previsto = comp ? comp.con.reduce((t, k) => t + principal(p.secciones.find((x) => x.clave === k)!), 0) : 0;
          const real = comp ? comp.conceptos.reduce((t, c) => t + (pagado[c]?.[i] ?? 0), 0) : 0;
          return (
            <Tarjeta key={s.clave} className="flex flex-col">
              <TituloTarjeta titulo={s.titulo} />
              <dl className="flex-1 px-5 py-3">
                {s.filas.filter((f) => visible(f, i)).map((f) => <Linea key={f.nombre} f={f} i={i} />)}
              </dl>
              {comp && conPagado && (
                <div className="border-t border-borde px-5 py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-tinta-2">{comp.texto}</span>
                    <span className="cifra font-semibold text-tinta">{soles(real)}</span>
                  </div>
                  {previsto > 0 && <Avance real={real} previsto={previsto} />}
                </div>
              )}
            </Tarjeta>
          );
        })}
      </div>

      <Tarjeta>
        <TituloTarjeta titulo={`Vencimientos de préstamos de ${MESES[i].toLowerCase()}`} icono={CalendarClock}
          descripcion={delMes.length ? `${delMes.length} ${delMes.length === 1 ? "cuota" : "cuotas"}, ${soles(r.prestamos[i])}` : "Sin cuotas este mes"} />
        {delMes.length > 0 && (
          <div className="desplazable overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-xs font-semibold text-tinta-3">
                  <th scope="col" className="px-5 py-2 text-left">Fecha</th>
                  <th scope="col" className="px-3 py-2 text-left">Préstamo</th>
                  <th scope="col" className="px-3 py-2 text-right">Capital</th>
                  <th scope="col" className="px-3 py-2 text-right">Interés</th>
                  <th scope="col" className="px-3 py-2 text-right">Seguro</th>
                  <th scope="col" className="px-5 py-2 text-right">Cuota</th>
                </tr>
              </thead>
              <tbody>
                {delMes.map((c) => (
                  <tr key={c.id} className="border-t border-borde/70">
                    <td className="cifra px-5 py-2.5 font-semibold">{fecha(c.vencimiento)}</td>
                    <td className="px-3 py-2.5">{c.prestamo}</td>
                    <td className="cifra px-3 py-2.5 text-right text-tinta-2">{monto(c.amortizacion)}</td>
                    <td className="cifra px-3 py-2.5 text-right text-tinta-2">{monto(c.interes)}</td>
                    <td className="cifra px-3 py-2.5 text-right text-tinta-2">{c.seguro ? monto(c.seguro) : "—"}</td>
                    <td className="cifra px-5 py-2.5 text-right font-semibold">{monto(c.cuota)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </div>
  );
}

/** Una fila se ve en el mes si tiene monto, o si es el total de su sección. */
const visible = (f: FilaPronostico, i: number) => f.valores[i] !== 0 || (!!f.fuerte && !f.unidades);

/** Un mes de lo real (años con datos y sin pronóstico): cada sección con lo de ese mes. */
export function VistaMesReal({ secciones, mes }: { secciones: SeccionPronostico[]; mes: number }) {
  const i = mes - 1;
  const conDato = secciones.map((s) => ({ ...s, filas: s.filas.filter((f) => f.valores[i] !== 0) })).filter((s) => s.filas.length);
  if (!conDato.length) return <Tarjeta><p className="px-5 py-6 text-sm text-tinta-2">Sin datos en {MESES[i].toLowerCase()}.</p></Tarjeta>;
  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      {conDato.map((s) => (
        <Tarjeta key={s.clave} className="flex flex-col">
          <TituloTarjeta titulo={s.titulo} />
          <dl className="flex-1 px-5 py-3">
            {s.filas.map((f) => <Linea key={f.nombre} f={f} i={i} />)}
          </dl>
        </Tarjeta>
      ))}
    </div>
  );
}

function Linea({ f, i }: { f: FilaPronostico; i: number }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3", f.fuerte ? "py-1.5" : "py-0.5 pl-3 text-sm text-tinta-2")}>
      <dt className={cx(f.fuerte && "font-semibold text-tinta")}>{f.nombre}</dt>
      <dd className={cx("cifra", f.fuerte ? "text-lg font-semibold text-tinta" : "")}>{f.unidades ? f.valores[i] : monto(f.valores[i])}</dd>
    </div>
  );
}

/** Cuánto va de lo previsto: barra y porcentaje. */
function Avance({ real, previsto }: { real: number; previsto: number }) {
  const p = real / previsto;
  return (
    <div className="mt-2">
      <div className="h-1.5 overflow-hidden rounded-full bg-fondo" role="img" aria-label={`${Math.round(p * 100)} % de lo previsto`}>
        <div className={cx("h-full rounded-full", p > 1.05 ? "bg-peligro" : "bg-primario")} style={{ width: `${Math.min(100, p * 100)}%` }} />
      </div>
      <p className="mt-1 text-xs text-tinta-3">{Math.round(p * 100)} % de lo previsto ({soles(previsto)})</p>
    </div>
  );
}
