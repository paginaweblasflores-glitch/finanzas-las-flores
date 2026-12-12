import type { Metadata } from "next";
import { Fragment } from "react";
import { NotaPrueba } from "@/components/nota-prueba";
import { SelectorCorte } from "@/components/selector-corte";
import { Insignia, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerHayPrueba, leerPyg } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { calcularResultado, estadoRatio, listaRatios, mesesDelInforme, nombreMeses, pct, puntos, recortar, textoRatio, total } from "@/lib/ejecutivo";
import { exigirModulo } from "@/lib/sesion";
import { cx, hoyLima, MESES_CORTOS } from "@/lib/utils";

export const metadata: Metadata = { title: "Ratios financieros" };

export default function PaginaRatios({ searchParams }: PageProps<"/ratios">) {
  return <Contenido searchParams={searchParams} />;
}

const th = "border-b border-borde-cabecera bg-cabecera px-3 py-2.5 text-xs font-semibold text-tinta-2";
const td = "cifra whitespace-nowrap px-3 py-2.5 text-right";
const ESTADOS = { bien: { tono: "exito", texto: "En meta" }, atencion: { tono: "aviso", texto: "Cerca" }, mal: { tono: "peligro", texto: "Fuera de meta" } } as const;

/** Ratios del estado de resultados: contra el año anterior, la meta y el sector, y su evolución mensual y anual. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/ratios">["searchParams"] }) {
  await exigirModulo("ratios");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, anios, hayPrueba] = await Promise.all([leerCatalogos(), leerAnios(), leerHayPrueba()]);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const { anio } = corte;
  const { meses, enCurso } = mesesDelInforme(corte, hoy);
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const primero = Math.min(...anios, anio - 1);
  const filas = await leerPyg(primero, Math.max(...anios), null);

  const anual = calcularResultado(filas, lineas, anio);
  const act = recortar(anual, meses);
  const previo = recortar(calcularResultado(filas, lineas, anio - 1), meses);
  const ant = !enCurso && total(previo.ingresos) ? previo : null;
  const ratios = listaRatios(cat.parametros);
  const grupos = [...new Set(ratios.map((r) => r.grupo))];

  // Todos los años con datos; el año en curso, solo con sus meses cerrados
  const anioHoy = Number(hoy.slice(0, 4));
  const porAnio = [...anios].sort((a, b) => a - b).map((a) => {
    const r = calcularResultado(filas, lineas, a);
    return { a, r: a === anioHoy ? recortar(r, r.mesesConDatos.filter((m) => m < Number(hoy.slice(5, 7)))) : r };
  }).filter((x) => total(x.r.ingresos) > 0);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ratios financieros</h1>
          <p className="mt-1 text-sm text-tinta-2">Consolidado · {nombreMeses(meses, anio)}{enCurso ? " (en curso)" : ""}</p>
        </div>
        <SelectorCorte corte={corte} anios={anios} ruta="/ratios" params={sp} hoy={hoy} />
      </header>
      {hayPrueba && <NotaPrueba />}

      <Tarjeta className="overflow-hidden">
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr>
                <th className={cx(th, "pl-5 text-left")}>Ratio</th><th className={cx(th, "text-right")}>{anio}</th><th className={cx(th, "text-right")}>{anio - 1}</th><th className={cx(th, "text-right")}>Variación</th>
                <th className={cx(th, "text-right")}>Meta</th><th className={cx(th, "text-right")}>Sector</th><th className={cx(th, "pr-5 text-left")}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <Fragment key={g}>
                  <tr><th colSpan={7} scope="rowgroup" className="border-b border-borde bg-superficie-2 px-5 py-2 text-left text-[13px] font-semibold">{g}</th></tr>
                  {ratios.filter((r) => r.grupo === g).map((r) => {
                    const a = r.valor(act);
                    const b = ant ? r.valor(ant) : null;
                    const d = a !== null && b !== null ? a - b : null;
                    const aFavor = d === null || Math.abs(d) < 0.0005 ? null : (d > 0) === (r.mejor === "alto");
                    const e = estadoRatio(r, a);
                    return (
                      <tr key={r.nombre} className="border-b border-borde/70">
                        <th scope="row" className="px-5 py-2.5 text-left font-medium">{r.nombre}<span className="block text-xs font-normal text-tinta-3">{r.formula}</span></th>
                        <td className={cx(td, "text-[15px] font-bold")}>{textoRatio(r, a)}</td>
                        <td className={cx(td, "text-tinta-2")}>{textoRatio(r, b)}</td>
                        <td className={cx(td, "font-medium", aFavor === null ? "text-tinta-3" : aFavor ? "text-exito" : "text-peligro")}>
                          {d === null ? "—" : r.unidad === "veces" ? `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}×` : puntos(d)}
                        </td>
                        <td className={cx(td, "text-tinta-2")}>{r.meta === undefined ? "—" : `${r.mejor === "alto" ? "≥" : "≤"} ${pct(r.meta, 0)}`}</td>
                        <td className={cx(td, "text-tinta-2")}>{r.sector ?? "—"}</td>
                        <td className="px-3 py-2.5 pr-5">{e ? <Insignia tono={ESTADOS[e].tono}>{ESTADOS[e].texto}</Insignia> : <span className="text-tinta-3">Sin meta</span>}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-borde px-5 py-3 text-xs text-tinta-3">
          Sector: restaurantes de servicio completo en Estados Unidos (Toast, ChowNow y Citrin Cooperman 2025). Sirve de orientación; las metas propias se cambian en Configuración.
        </p>
      </Tarjeta>

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Evolución mensual, ${anio}`} />
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[1080px] text-[13px]">
            <thead><tr><th className={cx(th, "pl-5 text-left")}>Ratio</th>{MESES_CORTOS.map((m, i) => <th key={m} className={cx(th, "text-right")}>{m}{anio === anioHoy && i + 1 === Number(hoy.slice(5, 7)) ? " *" : ""}</th>)}</tr></thead>
            <tbody>
              {ratios.filter((r) => r.unidad === "porcentaje").map((r) => (
                <tr key={r.nombre} className="border-b border-borde/70">
                  <th scope="row" className="whitespace-nowrap px-5 py-2 text-left font-medium">{r.nombre}</th>
                  {MESES_CORTOS.map((m, i) => {
                    const v = anual.mesesConDatos.includes(i + 1) ? r.valor(recortar(anual, [i + 1])) : null;
                    const enMarcha = anio === anioHoy && i + 1 === Number(hoy.slice(5, 7));
                    const e = enMarcha ? null : estadoRatio(r, v);
                    return <td key={m} className={cx("cifra px-3 py-2 text-right", enMarcha && "text-tinta-3", e === "bien" && "bg-exito-suave/70", e === "atencion" && "bg-aviso-suave/80", e === "mal" && "bg-peligro-suave/80")}>{pct(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">Fondo verde: en meta. Amarillo: a menos de 5 puntos. Rojo: fuera de meta. Sin fondo: ratio sin meta.{anio === anioHoy ? " * Mes en curso, sin evaluar." : ""}</p>
      </Tarjeta>

      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo="Comparativo por año" descripcion={`${anioHoy}: solo meses cerrados`} />
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr><th className={cx(th, "pl-5 text-left")}>Ratio</th>{porAnio.map((x) => <th key={x.a} className={cx(th, "text-right")}>{x.a}</th>)}</tr></thead>
            <tbody>
              {ratios.map((r) => (
                <tr key={r.nombre} className="border-b border-borde/70">
                  <th scope="row" className="px-5 py-2 text-left font-medium">{r.nombre}</th>
                  {porAnio.map((x) => <td key={x.a} className={td}>{textoRatio(r, r.valor(x.r))}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
      <p className="max-w-3xl text-sm text-tinta-3">
        Liquidez corriente, endeudamiento, ROA y ROE necesitan el balance general (activos, deudas y patrimonio), que todavía no se registra en el sistema.
      </p>
    </div>
  );
}
