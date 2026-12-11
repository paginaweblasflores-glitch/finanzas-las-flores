import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDownRight, ArrowUpRight, BadgeDollarSign, Crosshair, Gauge, LineChart, Settings2, Target } from "lucide-react";
import { GraficoLineas } from "@/components/graficos/lineas";
import { SERIES } from "@/components/graficos/paleta";
import { SelectorCorte } from "@/components/selector-corte";
import { CargandoPagina, EncabezadoPagina, Insignia, Semaforo, Tarjeta, TarjetaKpi, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerPyg } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import { calcularResultado, indicadores, puntoEquilibrio, ratio, recortar, semaforo, total, type Resultado } from "@/lib/pyg";
import { exigirModulo, negocioElegido } from "@/lib/sesion";
import { cx, hoyLima, MESES_CORTOS, porcentaje, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Tablero gerencial" };

export default function PaginaIndicadores({ searchParams }: PageProps<"/indicadores">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/indicadores">["searchParams"] }) {
  await exigirModulo("indicadores");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, codigo, anios] = await Promise.all([leerCatalogos(), negocioElegido(), leerAnios()]);
  const hoy = hoyLima();
  const anioActual = Number(hoy.slice(0, 4));
  const corte = leerCorte(sp, anios, hoy);
  const anio = corte.anio;
  const negocio = cat.negocios.find((n) => n.codigo === codigo) ?? null;
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const desde = Math.min(...anios);

  const filas = await leerPyg(desde, anio, negocio?.id ?? null);
  const porAnio = new Map<number, Resultado>();
  for (let a = desde; a <= anio; a++) porAnio.set(a, calcularResultado(filas, lineas, a));
  const r = porAnio.get(anio)!;
  const rPrevio = porAnio.get(anio - 1);
  const p = cat.parametros;

  // ---- Lo del corte elegido (año, semestre, trimestre o mes) ----
  const rc = recortar(r, corte.meses);
  const kpis = indicadores(rc, p);
  const pe = puntoEquilibrio(rc);
  const ingresos = total(rc.ingresos);
  const neta = total(rc.utilidadNeta);
  const gastos = ingresos - neta;
  // Comparar contra los mismos meses (con datos) del año anterior
  const mismos = rPrevio ? recortar(rPrevio, rc.mesesConDatos) : null;
  const variacion = (a: number, b: number | undefined) =>
    b ? (
      <span className="flex items-center gap-1.5">
        <Insignia tono={a >= b ? "exito" : "peligro"}>{a >= b ? "▲" : "▼"} {porcentaje(Math.abs((a - b) / Math.abs(b)))}</Insignia>
        <span className="text-tinta-3">vs. mismo periodo {anio - 1}</span>
      </span>
    ) : undefined;

  // Comparativo: hasta 4 años, el color sigue al año (orden fijo, el más antiguo primero)
  const aniosComparar = [...porAnio.keys()].filter((a) => a <= anio).slice(-4);
  const coloresAnio = (i: number) => [SERIES[2], SERIES[3], SERIES[6], SERIES[0]][i + (4 - aniosComparar.length)];

  // ---- Pronóstico del año (3 escenarios), como la hoja PRONÓSTICO ----
  const previo = porAnio.get(anio - 1);
  const mesesReales = r.mesesConDatos;
  const ultimoReal = mesesReales.length ? Math.max(...mesesReales) : 0;
  const ventasYtd = mesesReales.reduce((s, m) => s + r.ingresos[m - 1], 0);
  const ventasYtdPrevio = previo ? mesesReales.reduce((s, m) => s + previo.ingresos[m - 1], 0) : 0;
  const crecimiento = ventasYtdPrevio ? ventasYtd / ventasYtdPrevio - 1 : 0;
  const margenYtd = ventasYtd ? mesesReales.reduce((s, m) => s + r.utilidadNeta[m - 1], 0) / ventasYtd : 0;
  const promedioMes = mesesReales.length ? ventasYtd / mesesReales.length : 0;
  const escenarios = [
    { nombre: "Conservador", ajusteC: p.esc_crecimiento_conservador ?? -0.05, ajusteM: p.esc_margen_conservador ?? -0.02, color: SERIES[1] },
    { nombre: "Base", ajusteC: 0, ajusteM: 0, color: SERIES[0] },
    { nombre: "Optimista", ajusteC: p.esc_crecimiento_optimista ?? 0.05, ajusteM: p.esc_margen_optimista ?? 0.02, color: SERIES[2] },
  ].map((e) => {
    const ventas = MESES_CORTOS.map((_, i) => {
      if (i + 1 <= ultimoReal) return r.ingresos[i];
      const base = previo && previo.ingresos[i] ? previo.ingresos[i] : promedioMes;
      return base * (1 + crecimiento + e.ajusteC);
    });
    const margen = margenYtd + e.ajusteM;
    const utilidad = ventas.reduce((s, v, i) => s + (i + 1 <= ultimoReal ? r.utilidadNeta[i] : v * margen), 0);
    return { ...e, ventas, margen, totalVentas: total(ventas), utilidad };
  });
  const hayPronostico = corte.escala === "anio" && anio === anioActual && ultimoReal > 0 && ultimoReal < 12;
  const sinDatos = rc.mesesConDatos.length === 0;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Tablero gerencial"
        descripcion={`${negocio ? negocio.nombre : "Todos los negocios"} · ${corte.etiqueta}${sinDatos ? " · sin movimientos en este periodo" : ""}`}
      />
      <SelectorCorte corte={corte} anios={anios} ruta="/indicadores" params={sp} hoy={hoy} />

      {/* Lo primero: cuánto entró, cuánto salió, cuánto quedó */}
      <div className="grid gap-4 sm:grid-cols-3">
        <TarjetaKpi etiqueta={`Ingresos · ${corte.etiqueta}`} valor={soles(ingresos)} icono={ArrowUpRight} color="exito"
          detalle="Ventas y otros ingresos" pie={variacion(ingresos, mismos ? total(mismos.ingresos) : undefined)} />
        <TarjetaKpi etiqueta={`Costos y gastos · ${corte.etiqueta}`} valor={soles(gastos)} icono={ArrowDownRight} color="peligro"
          detalle={ingresos ? `${porcentaje(gastos / ingresos)} de los ingresos` : "Todo lo que se pagó"} />
        <TarjetaKpi etiqueta={`Utilidad neta · ${corte.etiqueta}`} valor={soles(neta)} icono={BadgeDollarSign} color={neta >= 0 ? "primario" : "aviso"}
          detalle={ingresos ? `Margen neto ${porcentaje(neta / ingresos)}` : "Sin ingresos en el periodo"}
          pie={variacion(neta, mismos ? total(mismos.utilidadNeta) : undefined)} />
      </div>

      {/* KPIs con semáforo */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => {
          const est = semaforo(k.valor, k.meta ?? 0, k.sentido, k.tolerancia);
          const avance = k.valor !== null && k.meta ? Math.min(Math.max(k.valor / (k.sentido === "mayor" ? k.meta : k.meta * 2), 0), 1) : 0;
          return (
            <div key={k.clave} className="rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-tinta-2">{k.nombre}</p>
                <Semaforo estado={est} />
              </div>
              <p className="cifra mt-2 text-[28px] font-semibold leading-none tracking-tight">{porcentaje(k.valor)}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fondo" aria-hidden>
                <div
                  className={cx("h-full rounded-full", est === "bien" ? "bg-exito" : est === "atencion" ? "bg-acento" : est === "mal" ? "bg-peligro" : "bg-borde-fuerte")}
                  style={{ width: `${avance * 100}%` }}
                />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-tinta-3">
                <Target className="size-3.5" aria-hidden />
                Meta {k.sentido === "mayor" ? "≥" : "≤"} {porcentaje(k.meta, 0)} · {k.definicion}
              </p>
            </div>
          );
        })}
        <Link href="/configuracion?pestana=metas" className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-borde-fuerte p-5 text-center text-sm text-tinta-2 transition hover:border-primario hover:bg-primario-suave hover:text-primario">
          <Settings2 className="size-5" aria-hidden />
          Ajustar metas y escenarios
        </Link>
      </div>

      {/* Punto de equilibrio del periodo */}
      <Tarjeta>
          <TituloTarjeta titulo="Punto de equilibrio" descripcion={`${corte.etiqueta} · cuánto hay que vender para no perder`} icono={Crosshair} />
          <dl className="divide-y divide-borde text-sm">
            {[
              ["Ingresos del periodo", soles(pe.ventas)],
              ["Costos variables (proveedores + planilla producción)", soles(pe.variables)],
              ["Margen de contribución", `${soles(pe.contribucion)} · ${porcentaje(pe.pctContribucion)}`],
              ["Costos fijos operativos", soles(pe.fijos)],
            ].map(([a, b]) => (
              <div key={a} className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-tinta-2">{a}</dt>
                <dd className="cifra text-right font-medium">{b}</dd>
              </div>
            ))}
            <div className="bg-primario-suave/50 px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <dt className="font-semibold">Punto de equilibrio mensual</dt>
                <dd className="cifra text-lg font-bold text-primario-oscuro">{pe.peMensual !== null ? soles(pe.peMensual) : "—"}</dd>
              </div>
              <p className="mt-1 text-xs text-tinta-3">
                {pe.holgura !== null
                  ? `Se vende ${porcentaje(Math.abs(pe.holgura))} ${pe.holgura >= 0 ? "por encima" : "por debajo"} del punto de equilibrio (${pe.meses} ${pe.meses === 1 ? "mes" : "meses"}).`
                  : "Sin datos suficientes."}
              </p>
            </div>
          </dl>
      </Tarjeta>

      {/* Vista anual: comparativo entre años y pronóstico de cierre */}
      {corte.escala === "anio" && (<>
      <div className="grid gap-4">
        <Tarjeta>
          <TituloTarjeta titulo="Ingresos por mes, año contra año" descripcion="Estacionalidad y crecimiento" icono={LineChart} />
          <div className="p-5">
            <GraficoLineas
              titulo="Ingresos por mes de cada año"
              etiquetas={MESES_CORTOS}
              series={aniosComparar.map((a, i) => ({
                nombre: String(a),
                color: coloresAnio(i),
                valores: porAnio.get(a)!.ingresos.map((v, m) => (porAnio.get(a)!.mesesConDatos.includes(m + 1) ? v : null)),
              }))}
            />
          </div>
        </Tarjeta>
      </div>

      {/* Comparativo anual en tabla */}
      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo="Comparativo anual" descripcion="Cada año completo; el año en curso solo con meses reales" icono={Gauge} />
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-borde-cabecera bg-cabecera text-xs font-semibold uppercase tracking-wide text-tinta-2">
                <th className="px-5 py-3 text-left">Indicador</th>
                {[...porAnio.keys()].map((a) => <th key={a} className="px-4 py-3 text-right">{a}{a === anioActual ? " *" : ""}</th>)}
              </tr>
            </thead>
            <tbody>
              {[
                { n: "Ingresos", f: (x: Resultado) => soles(total(x.ingresos)) },
                { n: "Crecimiento", f: (x: Resultado, a: number) => { const pr = porAnio.get(a - 1); return pr && total(pr.ingresos) ? porcentaje(total(x.ingresos) / total(pr.ingresos) - 1) : "—"; } },
                { n: "Utilidad bruta", f: (x: Resultado) => soles(total(x.utilidadBruta)) },
                { n: "Margen bruto", f: (x: Resultado) => porcentaje(ratio(total(x.utilidadBruta), total(x.ingresos))) },
                { n: "Utilidad operativa", f: (x: Resultado) => soles(total(x.utilidadOperativa)) },
                { n: "Margen operativo", f: (x: Resultado) => porcentaje(ratio(total(x.utilidadOperativa), total(x.ingresos))) },
                { n: "Utilidad neta", f: (x: Resultado) => soles(total(x.utilidadNeta)), fuerte: true },
                { n: "Margen neto", f: (x: Resultado) => porcentaje(ratio(total(x.utilidadNeta), total(x.ingresos))), fuerte: true },
                { n: "Costo laboral %", f: (x: Resultado) => porcentaje(ratio(total(x.costoLaboral), total(x.ingresos))) },
                { n: "Prime cost %", f: (x: Resultado) => porcentaje(ratio(total(x.costoLaboral) + total(x.proveedores), total(x.ingresos))) },
              ].map((fila) => (
                <tr key={fila.n} className={cx("border-b border-borde/70", fila.fuerte && "bg-primario-suave/40 font-semibold")}>
                  <td className="px-5 py-2.5 text-tinta-2">{fila.n}</td>
                  {[...porAnio.entries()].map(([a, x]) => (
                    <td key={a} className="cifra px-4 py-2.5 text-right">{x.mesesConDatos.length ? fila.f(x, a) : <span className="text-tinta-3">Sin datos</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">* Año en curso: no es comparable como año completo; usa el pronóstico de abajo.</p>
      </Tarjeta>

      {/* Pronóstico */}
      <Tarjeta>
        <TituloTarjeta
          titulo={`Pronóstico de cierre ${anio}`}
          descripcion="Meses reales + proyección con el crecimiento observado frente al año anterior"
          icono={Target}
          accion={hayPronostico ? <Insignia tono="info">Crecimiento observado {porcentaje(crecimiento)}</Insignia> : undefined}
        />
        {hayPronostico ? (
          <div className="grid gap-6 p-5 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <GraficoLineas
                titulo="Ingresos reales y proyectados por escenario"
                etiquetas={MESES_CORTOS}
                series={escenarios.map((e) => ({
                  nombre: e.nombre,
                  color: e.color,
                  punteada: e.nombre !== "Base",
                  valores: e.ventas.map((v, i) => (i + 1 < ultimoReal ? null : v)),
                })).concat([{ nombre: "Real", color: "#0f172a", punteada: false, valores: r.ingresos.map((v, i) => (i + 1 <= ultimoReal ? v : null)) }])}
              />
            </div>
            <div className="grid gap-3 xl:col-span-2">
              {escenarios.map((e) => (
                <div key={e.nombre} className="rounded-xl border border-borde p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <span className="size-2.5 rounded-full" style={{ background: e.color }} aria-hidden />
                    {e.nombre}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div><p className="text-xs text-tinta-3">Ingresos al cierre</p><p className="cifra font-semibold">{soles(e.totalVentas)}</p></div>
                    <div><p className="text-xs text-tinta-3">Utilidad neta estimada</p><p className="cifra font-semibold">{soles(e.utilidad)}</p></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-tinta-3">
            El pronóstico se muestra para el año en curso cuando tiene meses reales y aún no termina.
          </p>
        )}
      </Tarjeta>
      </>)}
    </div>
  );
}
