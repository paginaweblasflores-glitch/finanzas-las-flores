import type { Metadata } from "next";
import { SelectorCorte } from "@/components/selector-corte";
import { AvisoGastos, SelectorEmpresa, SinRegistros } from "@/components/selector-empresa";
import { FilaPlegable, SeccionPlegable } from "@/components/plegable";
import { EncabezadoPagina, Insignia, tabla, Tarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerPyg, leerSaldos } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { anioInicial, calcularResultado, estadoRatio, historia, listaRatios, mesesDelInforme, nombreMeses, pct, puntos, recortar, textoRatio, total } from "@/lib/ejecutivo";
import { mesesParciales, soloCompletos } from "@/lib/pyg";
import { gastosSinRegistrar, leerEmpresa } from "@/lib/empresa";
import { exigirModulo } from "@/lib/sesion";
import { cx, hoyLima, MESES_CORTOS } from "@/lib/utils";

export const metadata: Metadata = { title: "Ratios financieros" };

export default function PaginaRatios({ searchParams }: PageProps<"/ratios">) {
  return <Contenido searchParams={searchParams} />;
}

const { th, td } = tabla;
/** Los cuatro que se miran primero. Los demás se abren por grupo. */
const CLAVE: Record<string, string> = { "Margen bruto": "var(--color-bruta)", "Margen operativo": "var(--color-operativa)", "Margen neto": "var(--color-neta)", "Costo primo (prime cost)": "var(--color-ingresos)" };
const ESTADOS = { bien: { tono: "exito", texto: "En meta" }, atencion: { tono: "aviso", texto: "Cerca" }, mal: { tono: "peligro", texto: "Fuera de meta" } } as const;

/** Ratios del estado de resultados: contra el año anterior, la meta y el sector, y su evolución mensual y anual. */
async function Contenido({ searchParams }: { searchParams: PageProps<"/ratios">["searchParams"] }) {
  await exigirModulo("ratios");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, anios, saldos] = await Promise.all([leerCatalogos(), leerAnios(), leerSaldos()]);
  const empresa = leerEmpresa(sp, cat.negocios);
  const hoy = hoyLima();
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const filas = await leerPyg(Math.min(...anios), Math.max(...anios), empresa.id);
  const corte = leerCorte(sp, anios, hoy, anioInicial(filas, lineas, anios, hoy));
  const { anio } = corte;
  const { meses, enCurso } = mesesDelInforme(corte, hoy);

  const registrado = calcularResultado(filas, lineas, anio);
  const anual = soloCompletos(registrado);
  const parciales = mesesParciales(registrado).filter((p) => meses.includes(p.mes));
  const act = recortar(anual, meses);
  const previo = recortar(soloCompletos(calcularResultado(filas, lineas, anio - 1)), meses);
  const ant = !enCurso && total(previo.ingresos) ? previo : null;
  const trasanterior = recortar(soloCompletos(calcularResultado(filas, lineas, anio - 2)), meses);
  const antAnt = total(trasanterior.ingresos) ? trasanterior : null;
  const previoAnual = soloCompletos(calcularResultado(filas, lineas, anio - 1));
  const ratios = listaRatios(cat.parametros);
  const clave = ratios.filter((r) => CLAVE[r.nombre]);
  const grupos = [...new Set(ratios.map((r) => r.grupo))].map((g) => ({ g, de: ratios.filter((r) => r.grupo === g && !CLAVE[r.nombre]) }));

  // Todos los años con datos; el año en curso, solo con sus meses cerrados
  const anioHoy = Number(hoy.slice(0, 4));
  const porAnio = historia(filas, lineas, anios, hoy);

  const estado = (e: ReturnType<typeof estadoRatio>) => (e ? <Insignia tono={ESTADOS[e].tono}>{ESTADOS[e].texto}</Insignia> : <span className="text-tinta-3">Sin meta</span>);
  const datos = (r: (typeof ratios)[number]) => {
    const a = r.valor(act, ant);
    const b = ant ? r.valor(ant, antAnt) : null;
    const d = a !== null && b !== null ? a - b : null;
    const aFavor = d === null || Math.abs(d) < 0.0005 ? null : (d > 0) === (r.mejor === "alto");
    return {
      a, b, e: estadoRatio(r, a), meta: r.meta === undefined ? "—" : `${r.mejor === "alto" ? "≥" : "≤"} ${pct(r.meta, 0)}`,
      cambio: <span className={cx("font-semibold", aFavor === null ? "text-tinta-3" : aFavor ? "text-exito" : "text-peligro")}>{d === null ? "—" : r.unidad === "veces" ? `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}×` : puntos(d)}</span>,
    };
  };

  return (
    <div className="space-y-5">
      <EncabezadoPagina
        titulo="Ratios financieros"
        descripcion={<>{empresa.nombre} · {nombreMeses(meses, anio)}{enCurso ? " (en curso)" : ""}</>}
        acciones={<><SelectorEmpresa empresa={empresa} negocios={cat.negocios} ruta="/ratios" params={sp} /><SelectorCorte corte={corte} anios={anios} ruta="/ratios" params={sp} hoy={hoy} /></>}
      />
      {anio === anioHoy && <AvisoGastos faltan={gastosSinRegistrar(cat, saldos, empresa)} />}

      {!anual.mesesConDatos.length ? <SinRegistros empresa={empresa} anio={anio} parciales={parciales} /> : <>
      <Tarjeta className="overflow-hidden">
        <div className="desplazable overflow-x-auto">
          <table className="w-full text-sm sm:min-w-[560px]">
            <thead>
              <tr>
                <th className={cx(th, "text-left")}>Ratio</th><th className={cx(th, "text-right")}>{anio}</th><th className={cx(th, "text-right max-sm:hidden")}>Meta</th><th className={cx(th, "text-left")}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {clave.map((r) => {
                const x = datos(r);
                return (
                  <FilaPlegable
                    key={r.nombre}
                    titulo={r.nombre}
                    color={CLAVE[r.nombre]}
                    celdas={<><td className={cx(td, "text-lg font-bold leading-6")}>{textoRatio(r, x.a)}</td><td className={cx(td, "text-tinta-2 max-sm:hidden")}>{x.meta}</td><td className="px-4 py-3 align-top">{estado(x.e)}</td></>}
                    detalle={[
                      ["Cómo se calcula", r.formula], ["Meta", x.meta], [`En ${anio - 1}`, textoRatio(r, x.b)], ["Cambio en puntos", x.cambio], ...(r.sector ? [["Referencia del sector", r.sector]] : []),
                    ].map(([t, v], i) => <tr key={i} className={tabla.filaDetalle}><th scope="row" className={tabla.thDetalle}>{t}</th><td colSpan={3} className="cifra px-4 py-2 text-left font-medium text-tinta">{v}</td></tr>)}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      {grupos.map(({ g, de }) => de.length > 0 && (
        <SeccionPlegable key={g} titulo={g === "Crecimiento" ? "Crecimiento frente al año anterior" : `Más de ${g.toLowerCase()}`} descripcion={de.map((r) => r.nombre).join(", ")}>
          <div className="desplazable overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr><th className={cx(th, "text-left")}>Ratio</th><th className={cx(th, "text-right")}>{anio}</th><th className={cx(th, "text-right")}>{anio - 1}</th><th className={cx(th, "text-right")}>Cambio</th><th className={cx(th, "text-right")}>Meta</th><th className={cx(th, "text-right")}>Sector</th><th className={cx(th, "text-left")}>Estado</th></tr></thead>
              <tbody>
                {de.map((r) => {
                  const x = datos(r);
                  return (
                    <tr key={r.nombre} className="border-b border-borde hover:bg-superficie-2">
                      <th scope="row" className="px-4 py-3 text-left font-semibold">{r.nombre}<span className="block text-xs font-normal text-tinta-3">{r.formula}</span></th>
                      <td className={cx(td, "font-bold")}>{textoRatio(r, x.a)}</td><td className={cx(td, "text-tinta-2")}>{textoRatio(r, x.b)}</td><td className={td}>{x.cambio}</td>
                      <td className={cx(td, "text-tinta-2")}>{x.meta}</td><td className={cx(td, "text-tinta-2")}>{r.sector ?? "—"}</td><td className="px-4 py-3 align-top">{estado(x.e)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SeccionPlegable>
      ))}

      <SeccionPlegable titulo={`Evolución mes a mes, ${anio}`} descripcion="Cada ratio con su color según la meta">
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
            <thead><tr><th className={cx(th, "text-left")}>Ratio</th>{MESES_CORTOS.map((m, i) => <th key={m} className={cx(th, "text-right")}>{m}{anio === anioHoy && i + 1 === Number(hoy.slice(5, 7)) ? " *" : ""}</th>)}</tr></thead>
            <tbody>
              {ratios.filter((r) => r.unidad === "porcentaje").map((r) => (
                <tr key={r.nombre} className="border-b border-borde/70">
                  <th scope="row" className="whitespace-nowrap px-4 py-2.5 text-left font-semibold">{r.nombre}</th>
                  {MESES_CORTOS.map((m, i) => {
                    const enMarcha = anio === anioHoy && i + 1 === Number(hoy.slice(5, 7));
                    // Un mes a medias contra uno entero daría una caída que no existe
                    const v = anual.mesesConDatos.includes(i + 1) && !(enMarcha && r.grupo === "Crecimiento") ? r.valor(recortar(anual, [i + 1]), previoAnual.mesesConDatos.includes(i + 1) ? recortar(previoAnual, [i + 1]) : null) : null;
                    const e = enMarcha ? null : estadoRatio(r, v);
                    return <td key={m} className={cx("cifra px-3 py-2.5 text-right", enMarcha && "text-tinta-3", e === "bien" && "bg-exito-suave/70", e === "atencion" && "bg-aviso-suave/80", e === "mal" && "bg-peligro-suave/80")}>{pct(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">Fondo verde: en meta. Amarillo: a menos de 5 puntos. Rojo: fuera de meta. Sin fondo: ratio sin meta.{anio === anioHoy ? " * Mes en curso, sin evaluar." : ""}</p>
      </SeccionPlegable>

      <SeccionPlegable titulo="Comparación entre años" descripcion={`${anioHoy}: solo meses cerrados`}>
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr><th className={cx(th, "text-left")}>Ratio</th>{porAnio.map((x) => <th key={x.anio} className={cx(th, "text-right")}>{x.anio}</th>)}</tr></thead>
            <tbody>
              {ratios.map((r) => (
                <tr key={r.nombre} className="border-b border-borde/70">
                  <th scope="row" className="px-4 py-2.5 text-left font-semibold">{r.nombre}</th>
                  {porAnio.map((x) => <td key={x.anio} className={td}>{textoRatio(r, r.valor(x.r, x.ant))}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SeccionPlegable>
      </>}
      <p className="max-w-3xl text-sm text-tinta-3">
        Liquidez corriente, endeudamiento, ROA y ROE necesitan el balance general (activos, deudas y patrimonio), que todavía no se registra en el sistema. La referencia del sector corresponde a restaurantes de servicio completo en Estados Unidos (Toast, ChowNow y Citrin Cooperman 2025) y es solo orientativa.
      </p>
    </div>
  );
}
