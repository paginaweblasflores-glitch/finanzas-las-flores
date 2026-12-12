import type { Metadata } from "next";
import { GraficoLineas } from "@/components/graficos/lineas";
import { NotaPrueba } from "@/components/nota-prueba";
import { EncabezadoPagina, EstadoVacio, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerHayPrueba, leerPyg } from "@/lib/cache";
import { calcularResultado, enteros, pct, pronosticar, total, variacion } from "@/lib/ejecutivo";
import { exigirModulo } from "@/lib/sesion";
import { cx, hoyLima, MESES, MESES_CORTOS } from "@/lib/utils";
import { TrendingUp } from "lucide-react";

export const metadata: Metadata = { title: "Pronóstico y demanda" };

const th = "border-b border-borde-cabecera bg-cabecera px-3 py-2.5 text-xs font-semibold text-tinta-2";
const td = "cifra whitespace-nowrap px-3 py-2 text-right";

/** Qué se espera de los próximos 12 meses y cómo se mueve la demanda a lo largo del año. */
export default async function PaginaPronostico() {
  await exigirModulo("pronostico");
  const [cat, anios, hayPrueba] = await Promise.all([leerCatalogos(), leerAnios(), leerHayPrueba()]);
  const hoy = hoyLima();
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const filas = await leerPyg(Math.min(...anios), anioHoy, null);
  const p = pronosticar(filas, lineas, hoy, cat.parametros);

  // ---- Demanda: ventas por mes de cada año (el mes en curso queda fuera) ----
  const porAnio = [...anios].sort((a, b) => a - b).map((a) => {
    const r = calcularResultado(filas, lineas, a);
    return { a, ventas: r.ingresos.map((v, i) => (r.mesesConDatos.includes(i + 1) && v > 0 && !(a === anioHoy && i + 1 >= mesHoy) ? v : null)) };
  }).filter((x) => x.ventas.some((v) => v !== null)).slice(-4);
  // Estacionalidad: cuánto vende cada mes frente al promedio de su año (solo años con 11 meses o más)
  const completos = porAnio.filter((x) => x.ventas.filter((v) => v !== null).length >= 11);
  const indice = MESES.map((_, i) => {
    const v = completos.map((x) => {
      const hay = x.ventas.filter((y): y is number => y !== null);
      const m = x.ventas[i];
      return m === null ? null : m / (total(hay) / hay.length);
    }).filter((y): y is number => y !== null);
    return v.length ? total(v) / v.length : null;
  });
  const conIndice = indice.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null).sort((a, b) => b.v - a.v);
  const COLORES = ["#b4c0cf", "#8494a9", "#2459d6", "#0f172a"].slice(-porAnio.length);

  const etiquetas = p ? [...p.real.map((x) => `${MESES_CORTOS[x.mes - 1]} ${String(x.anio).slice(2)}`), ...p.futuro.map((x) => `${MESES_CORTOS[x.mes - 1]} ${String(x.anio).slice(2)}`)] : [];
  const n = p?.real.length ?? 0;
  // La proyección arranca en el último mes real para que la línea no se corte
  const proyeccion = (j: number) => (p ? etiquetas.map((_, i) => (i < n - 1 ? null : i === n - 1 ? p.real[n - 1].ingresos : p.futuro[i - n].escenarios[j].ingresos)) : []);
  const ventasReal = p ? p.real.reduce((s, x) => s + x.ingresos, 0) : 0;
  const netaReal = p ? p.real.reduce((s, x) => s + x.neta, 0) : 0;

  return (
    <div className="space-y-5">
      <EncabezadoPagina titulo="Pronóstico y demanda" descripcion={`Consolidado · próximos 12 meses desde ${MESES[mesHoy - 1].toLowerCase()} ${anioHoy}, con los meses cerrados como base`} />
      {hayPrueba && <NotaPrueba />}

      {!p ? (
        <Tarjeta><EstadoVacio icono={TrendingUp} titulo="Faltan meses para pronosticar" texto="Se necesitan al menos tres meses cerrados con ingresos." /></Tarjeta>
      ) : (
        <>
          <Tarjeta className="overflow-hidden">
            <TituloTarjeta titulo="Ingresos reales y proyectados" descripcion="Línea continua: real. Línea cortada: pronóstico. La franja va del escenario conservador al optimista." />
            <div className="p-5">
              <GraficoLineas
                titulo="Ingresos reales de los últimos 12 meses y proyección de los siguientes 12"
                alto={300}
                etiquetas={etiquetas}
                banda={{ min: proyeccion(0), max: proyeccion(2), nombre: "Rango de escenarios" }}
                series={[
                  { nombre: "Real", color: "#0f172a", valores: etiquetas.map((_, i) => (i < n ? p.real[i].ingresos : null)) },
                  { nombre: "Año anterior", color: "#a3b0c2", valores: etiquetas.map((_, i) => (i < n ? (p.previo[i]?.ingresos ?? null) : null)) },
                  { nombre: "Pronóstico base", color: "#2459d6", punteada: true, valores: proyeccion(1) },
                ]}
              />
            </div>
            <div className="desplazable overflow-x-auto border-t border-borde">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr><th className={cx(th, "pl-5 text-left")}>12 meses</th><th className={cx(th, "text-right")}>Ingresos</th><th className={cx(th, "text-right")}>Crecimiento</th><th className={cx(th, "text-right")}>Margen neto</th><th className={cx(th, "text-right")}>Utilidad neta</th><th className={cx(th, "pr-5 text-right")}>Frente al real</th></tr></thead>
                <tbody>
                  <tr className="border-b border-borde/70 bg-superficie-2 font-semibold">
                    <th scope="row" className="px-5 py-2.5 text-left">Real, últimos {n} meses</th><td className={td}>{enteros(ventasReal)}</td><td className={td}>{pct(p.crecimiento)}</td><td className={td}>{pct(p.margen)}</td><td className={td}>{enteros(netaReal)}</td><td className={cx(td, "pr-5")}>—</td>
                  </tr>
                  {p.escenarios.map((e) => {
                    const d = e.neta - netaReal;
                    return (
                      <tr key={e.nombre} className={cx("border-b border-borde/70", e.nombre === "Base" && "bg-primario-suave/60 font-semibold")}>
                        <th scope="row" className="px-5 py-2.5 text-left font-medium">{e.nombre}</th><td className={td}>{enteros(e.ingresos)}</td><td className={td}>{pct(e.crecimiento)}</td><td className={td}>{pct(e.margen)}</td>
                        <td className={cx(td, e.neta < 0 && "text-peligro")}>{enteros(e.neta)}</td><td className={cx(td, "pr-5", d >= 0 ? "text-exito" : "text-peligro")}>{d > 0 ? "+" : ""}{enteros(d)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-borde px-5 py-3 text-xs text-tinta-3">
              Cómo se calcula: cada mes parte de la venta del mismo mes del año anterior y se ajusta con el crecimiento observado ({pct(p.crecimiento)}). Los escenarios varían el crecimiento y el margen; los puntos de ajuste están en Configuración.
            </p>
          </Tarjeta>

          <Tarjeta className="overflow-hidden">
            <TituloTarjeta titulo="Pronóstico mes a mes" descripcion="En soles" />
            <div className="desplazable overflow-x-auto">
              <table className="w-full min-w-[760px] text-[13px]">
                <thead>
                  <tr>
                    <th className={cx(th, "pl-5 text-left")}>Mes</th>
                    {p.escenarios.map((e) => <th key={e.nombre} className={cx(th, "text-right")}>Ingresos, {e.nombre.toLowerCase()}</th>)}
                    {p.escenarios.map((e) => <th key={e.nombre} className={cx(th, "text-right")}>Utilidad, {e.nombre.toLowerCase()}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {p.futuro.map((f) => (
                    <tr key={`${f.anio}-${f.mes}`} className="border-b border-borde/70">
                      <th scope="row" className="whitespace-nowrap px-5 py-2 text-left font-medium">{MESES[f.mes - 1]} {f.anio}</th>
                      {f.escenarios.map((e, j) => <td key={j} className={cx(td, j === 1 && "font-semibold")}>{enteros(e.ingresos, false)}</td>)}
                      {f.escenarios.map((e, j) => <td key={j} className={cx(td, j === 1 && "font-semibold", e.neta < 0 && "text-peligro")}>{enteros(e.neta, false)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tarjeta>
        </>
      )}

      {porAnio.length > 0 && (
        <Tarjeta className="overflow-hidden">
          <TituloTarjeta
            titulo="Evolución de la demanda"
            descripcion={conIndice.length ? `Medida por las ventas. Mes más fuerte: ${MESES[conIndice[0].i].toLowerCase()} (${pct(conIndice[0].v - 1, 0)} sobre el promedio). Mes más bajo: ${MESES[conIndice[conIndice.length - 1].i].toLowerCase()} (${pct(conIndice[conIndice.length - 1].v - 1, 0)}).` : "Medida por las ventas de cada mes"}
          />
          <div className="p-5">
            <GraficoLineas titulo="Ventas por mes de cada año" etiquetas={MESES_CORTOS} alto={270} series={porAnio.map((x, i) => ({ nombre: String(x.a), color: COLORES[i], valores: x.ventas }))} />
          </div>
          <div className="desplazable overflow-x-auto border-t border-borde">
            <table className="w-full min-w-[1080px] text-[13px]">
              <thead><tr><th className={cx(th, "pl-5 text-left")}>Crecimiento anual</th>{MESES_CORTOS.map((m) => <th key={m} className={cx(th, "text-right")}>{m}</th>)}</tr></thead>
              <tbody>
                {porAnio.slice(1).map((x, k) => (
                  <tr key={x.a} className="border-b border-borde/70">
                    <th scope="row" className="whitespace-nowrap px-5 py-2 text-left font-medium">{x.a} / {porAnio[k].a}</th>
                    {x.ventas.map((v, i) => {
                      const b = porAnio[k].ventas[i];
                      const d = v !== null && b !== null ? variacion(v, b) : null;
                      return <td key={i} className={cx(td, d === null ? "text-tinta-3" : d >= 0 ? "text-exito" : "text-peligro")}>{d === null ? "—" : `${d > 0 ? "+" : ""}${pct(d)}`}</td>;
                    })}
                  </tr>
                ))}
                <tr className="bg-superficie-2">
                  <th scope="row" className="whitespace-nowrap px-5 py-2 text-left font-medium">Índice de estacionalidad</th>
                  {indice.map((v, i) => <td key={i} className={cx(td, "font-semibold")}>{v === null ? "—" : (v * 100).toFixed(0)}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">Índice 100: un mes igual al promedio del año. 115 significa 15% más de demanda que un mes normal.</p>
        </Tarjeta>
      )}
    </div>
  );
}
