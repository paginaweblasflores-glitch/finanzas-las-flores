import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Table2 } from "lucide-react";
import { GraficoBarras } from "@/components/graficos/barras";
import { GraficoDona } from "@/components/graficos/dona";
import { COLOR_EGRESO, COLOR_INGRESO } from "@/components/graficos/paleta";
import { SelectorAnio } from "@/components/selector-anio";
import { SelectorCorte } from "@/components/selector-corte";
import { SelectorPeriodo } from "@/components/selector-periodo";
import { CargandoPagina, EncabezadoPagina, EstadoVacio, Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerResumenAnual, leerResumenConceptos, leerSerieDiaria, type FilaConcepto } from "@/lib/cache";
import { leerCorte, type Corte } from "@/lib/corte";
import { exigirModulo, negocioElegido } from "@/lib/sesion";
import type { Flujo } from "@/lib/tipos";
import { cx, hoyLima, MESES_CORTOS, monto, nombrePeriodo, periodoDe, periodoValido, porcentaje, rangoDePeriodo, soles } from "@/lib/utils";

export const metadata: Metadata = { title: "Resumen por conceptos" };

export default function PaginaResumen({ searchParams }: PageProps<"/resumen">) {
  return (
    <Suspense fallback={<CargandoPagina />}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/resumen">["searchParams"] }) {
  const perfil = await exigirModulo("resumen");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, codigo, anios] = await Promise.all([leerCatalogos(), negocioElegido(), leerAnios()]);
  const negocio = perfil.rol === "flujo_menor" ? null : cat.negocios.find((n) => n.codigo === codigo) ?? null;
  const hoy = hoyLima();
  const actual = periodoDe(hoy);
  const esGerente = perfil.rol === "gerente";
  // Gerencia: de lo general a lo particular (Año por defecto). Contadoras: mes a mes.
  const corte: Corte | null = esGerente ? leerCorte(sp, anios, hoy) : null;
  const vista = corte ? (corte.escala === "anio" ? "anio" : "rango") : sp.vista === "anio" ? "anio" : "mes";

  const flujo: Flujo | null =
    perfil.rol === "flujo_mayor" ? "mayor" : perfil.rol === "flujo_menor" ? "menor" : sp.flujo === "mayor" || sp.flujo === "menor" ? sp.flujo : null;

  const url = (cambios: Record<string, string | null>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...cambios })) if (v) q.set(k, v);
    return `/resumen?${q.toString()}`;
  };

  const pestana = (activo: boolean) =>
    cx("flex h-8 items-center rounded-lg px-3 text-sm font-semibold transition", activo ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo");

  const controles = (
    <div className="flex flex-wrap items-center gap-2">
      {esGerente && (
        <nav className="flex gap-1 rounded-xl border border-borde-fuerte bg-superficie p-1 shadow-tarjeta" aria-label="Flujo">
          {([[null, "Ambos flujos"], ["mayor", "Flujo mayor"], ["menor", "Flujo menor"]] as const).map(([v, t]) => (
            <Link key={t} href={url({ flujo: v })} scroll={false} className={pestana(flujo === v)}>{t}</Link>
          ))}
        </nav>
      )}
      {corte ? (
        <SelectorCorte corte={corte} anios={anios} ruta="/resumen" params={sp} hoy={hoy} />
      ) : (
        <nav className="flex gap-1 rounded-xl border border-borde-fuerte bg-superficie p-1 shadow-tarjeta" aria-label="Vista">
          <Link href={url({ vista: null })} scroll={false} className={pestana(vista === "mes")}>Por mes</Link>
          <Link href={url({ vista: "anio" })} scroll={false} className={pestana(vista === "anio")}>Año completo</Link>
        </nav>
      )}
    </div>
  );

  if (vista === "anio") {
    const anio = corte?.anio ?? (anios.includes(Number(sp.anio)) ? Number(sp.anio) : Number(hoy.slice(0, 4)));
    const porMes = await leerResumenAnual(anio, flujo, negocio?.id ?? null);
    return (
      <div className="space-y-6">
        <EncabezadoPagina
          titulo="Resumen por conceptos"
          descripcion={`Tabla dinámica del año ${anio}: cada concepto mes a mes${negocio ? ` · ${negocio.nombre}` : ""}.`}
          acciones={corte ? undefined : <>{controles}<SelectorAnio anios={anios} anio={anio} ruta="/resumen" params={sp} /></>}
        />
        {corte && controles}
        <Tarjeta>
          <TituloTarjeta titulo="Ingresos y egresos por mes" descripcion={`Año ${anio}. Sin contar traslados entre cuentas ni entregas a cajas.`} />
          <div className="p-5">
            <GraficoBarras
              titulo={`Ingresos y egresos por mes, ${anio}`}
              etiquetas={[...MESES_CORTOS]}
              series={[
                { nombre: "Ingresos", color: COLOR_INGRESO, valores: porMes.map((f) => f.filter((x) => x.tipo === "ingreso").reduce((t, x) => t + x.importe, 0)) },
                { nombre: "Egresos", color: COLOR_EGRESO, valores: porMes.map((f) => f.filter((x) => x.tipo === "egreso").reduce((t, x) => t + x.importe, 0)) },
              ]}
            />
          </div>
        </Tarjeta>
        {(["egreso", "ingreso"] as const).map((tipo) => (
          <TablaAnual key={tipo} tipo={tipo} porMes={porMes} />
        ))}
      </div>
    );
  }

  const periodo = periodoValido(sp.periodo, actual);
  const { desde, hasta } = corte ?? rangoDePeriodo(periodo);
  const etiqueta = corte ? corte.etiqueta : nombrePeriodo(periodo);
  const [filas, serie] = await Promise.all([
    leerResumenConceptos(desde, hasta, flujo, negocio?.id ?? null),
    leerSerieDiaria(desde, hasta, flujo, negocio?.id ?? null),
  ]);
  // Barras por día del periodo (un mes: 28 a 31 barras)
  const dias: string[] = [];
  for (let d = new Date(`${desde}T00:00:00Z`); d <= new Date(`${hasta}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) dias.push(d.toISOString().slice(0, 10));
  const porDia = new Map(serie.map((p) => [p.fecha, p]));

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Resumen por conceptos"
        descripcion={`Cuánto se movió en cada concepto y detalle · ${etiqueta}${negocio ? ` · ${negocio.nombre}` : ""}.`}
        acciones={corte ? undefined : <>{controles}<SelectorPeriodo periodo={periodo} actual={actual} ruta="/resumen" params={sp} /></>}
      />
      {corte && controles}
      {dias.length <= 31 && (
        <Tarjeta>
          <TituloTarjeta titulo="Ingresos y egresos por día" descripcion={`${etiqueta}. Sin contar traslados entre cuentas ni entregas a cajas.`} />
          <div className="p-5">
            <GraficoBarras
              titulo={`Ingresos y egresos por día, ${etiqueta}`}
              etiquetas={dias.map((d) => String(Number(d.slice(8, 10))))}
              series={[
                { nombre: "Ingresos", color: COLOR_INGRESO, valores: dias.map((d) => porDia.get(d)?.ingresos ?? 0) },
                { nombre: "Egresos", color: COLOR_EGRESO, valores: dias.map((d) => porDia.get(d)?.egresos ?? 0) },
              ]}
            />
          </div>
        </Tarjeta>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {(["egreso", "ingreso"] as const).map((tipo) => {
          const lista = filas.filter((f) => f.tipo === tipo);
          const porCategoria = agrupar(lista);
          const totalTipo = lista.reduce((s, f) => s + f.importe, 0);
          return (
            <Tarjeta key={tipo}>
              <TituloTarjeta
                titulo={`${tipo === "egreso" ? "Egresos" : "Ingresos"} por concepto · ${etiqueta}`}
                descripcion={`${soles(totalTipo)} en ${lista.reduce((s, f) => s + f.cantidad, 0)} movimientos`}
              />
              {lista.length ? (
                <>
                  <div className="border-b border-borde p-5">
                    <GraficoDona titulo={`${tipo === "egreso" ? "Egresos" : "Ingresos"} por concepto, ${etiqueta}`} etiquetaTotal="Total del mes"
                      datos={porCategoria.map((c) => ({ nombre: c.categoria, valor: c.total }))} />
                  </div>
                  <div>
                    {porCategoria.map((c) => (
                      <details key={c.categoria} className="group border-b border-borde last:border-0">
                        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 hover:bg-superficie-2">
                          <ChevronRight className="size-4 text-tinta-3 transition group-open:rotate-90" aria-hidden />
                          <span className="flex-1 font-medium">{c.categoria}</span>
                          <span className="text-xs text-tinta-3">{c.cantidad} mov.</span>
                          <span className="cifra w-14 text-right text-xs text-tinta-3">{porcentaje(c.total / (totalTipo || 1))}</span>
                          <span className="cifra w-32 text-right font-semibold">{soles(c.total)}</span>
                        </summary>
                        <ul className="bg-fondo/50 pb-2">
                          {c.detalles.map((d) => (
                            <li key={d.subcategoria} className="flex items-center gap-2 px-5 py-1.5 pl-12 text-sm">
                              <span className="flex-1 text-tinta-2">{d.subcategoria}</span>
                              <span className="text-xs text-tinta-3">{d.cantidad}</span>
                              <span className="cifra w-14 text-right text-xs text-tinta-3">{porcentaje(d.importe / (c.total || 1))}</span>
                              <span className="cifra w-32 text-right">{soles(d.importe)}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ))}
                  </div>
                </>
              ) : (
                <EstadoVacio icono={Table2} titulo={tipo === "egreso" ? "Sin egresos en el periodo" : "Sin ingresos en el periodo"} />
              )}
            </Tarjeta>
          );
        })}
      </div>
    </div>
  );
}

function agrupar(lista: FilaConcepto[]) {
  const mapa = new Map<string, { categoria: string; total: number; cantidad: number; detalles: FilaConcepto[] }>();
  for (const f of lista) {
    const g = mapa.get(f.categoria) ?? { categoria: f.categoria, total: 0, cantidad: 0, detalles: [] };
    g.total += f.importe;
    g.cantidad += f.cantidad;
    g.detalles.push(f);
    mapa.set(f.categoria, g);
  }
  return [...mapa.values()]
    .map((g) => ({ ...g, detalles: g.detalles.sort((a, b) => b.importe - a.importe) }))
    .sort((a, b) => b.total - a.total);
}

function TablaAnual({ tipo, porMes }: { tipo: "ingreso" | "egreso"; porMes: FilaConcepto[][] }) {
  const categorias = new Map<string, number[]>();
  porMes.forEach((filas, m) => {
    for (const f of filas.filter((x) => x.tipo === tipo)) {
      const arr = categorias.get(f.categoria) ?? Array(12).fill(0);
      arr[m] += f.importe;
      categorias.set(f.categoria, arr);
    }
  });
  const filas = [...categorias].sort((a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0));
  const totales = MESES_CORTOS.map((_, m) => filas.reduce((s, [, v]) => s + v[m], 0));
  const granTotal = totales.reduce((s, v) => s + v, 0);
  const c = "px-3 py-2.5 text-right whitespace-nowrap cifra";

  return (
    <Tarjeta className="overflow-hidden">
      <TituloTarjeta titulo={tipo === "egreso" ? "Egresos por concepto y mes" : "Ingresos por concepto y mes"} descripcion={`Total del año: ${soles(granTotal)}`} />
      {filas.length ? (
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[1100px] text-[13px]">
            <thead>
              <tr className="border-b border-borde-cabecera bg-cabecera text-xs font-semibold uppercase tracking-wide text-tinta-2">
                <th className="sticky left-0 bg-cabecera px-5 py-3 text-left">Concepto</th>
                {MESES_CORTOS.map((m) => <th key={m} className="px-3 py-3 text-right">{m}</th>)}
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {filas.map(([nombre, v]) => {
                const t = v.reduce((s, x) => s + x, 0);
                return (
                  <tr key={nombre} className="border-b border-borde/70 hover:bg-superficie-2">
                    <td className="sticky left-0 bg-superficie px-5 py-2.5 font-medium">{nombre}</td>
                    {v.map((x, i) => <td key={i} className={c}>{x ? monto(x) : <span className="text-tinta-3/60">—</span>}</td>)}
                    <td className={cx(c, "font-semibold")}>{monto(t)}</td>
                    <td className={cx(c, "text-tinta-3")}>{porcentaje(t / (granTotal || 1))}</td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-borde-fuerte bg-superficie-2 font-semibold">
                <td className="sticky left-0 bg-superficie-2 px-5 py-2.5">Total</td>
                {totales.map((x, i) => <td key={i} className={c}>{x ? monto(x) : "—"}</td>)}
                <td className={c}>{monto(granTotal)}</td>
                <td className={c}>100%</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <EstadoVacio icono={Table2} titulo="Sin datos en el año" />
      )}
    </Tarjeta>
  );
}
