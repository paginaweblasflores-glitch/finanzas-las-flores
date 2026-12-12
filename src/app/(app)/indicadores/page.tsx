import type { Metadata } from "next";
import { BotonImprimir } from "@/components/boton-imprimir";
import { GraficoLineas } from "@/components/graficos/lineas";
import { GraficoPuente } from "@/components/graficos/puente";
import { NotaPrueba } from "@/components/nota-prueba";
import { SelectorCorte } from "@/components/selector-corte";
import { Tarjeta, TituloTarjeta } from "@/components/ui";
import { leerAnios, leerCatalogos, leerHayPrueba, leerPyg, leerSaldos } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import {
  calcularResultado, comentar, enteros, mesesDelInforme, nombreMeses, pct, puente, puntos, recortar, titular, total, variacion, type UnidadNegocio,
} from "@/lib/ejecutivo";
import { gastoPorRubro, puntoEquilibrio, ratio, type Resultado } from "@/lib/pyg";
import { exigirModulo } from "@/lib/sesion";
import { cx, fechaLarga, hoyLima, MESES_CORTOS } from "@/lib/utils";

export const metadata: Metadata = { title: "Informe ejecutivo" };

export default function PaginaIndicadores({ searchParams }: PageProps<"/indicadores">) {
  return <Contenido searchParams={searchParams} />;
}

const th = "border-b border-borde-cabecera bg-cabecera px-3 py-2.5 text-xs font-semibold text-tinta-2";
const td = "cifra whitespace-nowrap px-3 py-2 text-right";
const tono = (v: number | null) => (v === null || Math.abs(v) < 0.0005 ? "text-tinta-3" : v > 0 ? "text-exito" : "text-peligro");
const conSigno = (v: number) => `${v > 0 ? "+" : ""}${enteros(v, false)}`;
const pctSigno = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${pct(v)}`);

/**
 * Informe ejecutivo consolidado, con el orden de un informe de directorio:
 * mensaje principal → indicadores contra el año anterior → utilidades mes a mes → qué explica el cambio →
 * estado de resultados resumido → unidades de negocio → comentario.
 */
async function Contenido({ searchParams }: { searchParams: PageProps<"/indicadores">["searchParams"] }) {
  await exigirModulo("indicadores");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, anios, saldos, hayPrueba] = await Promise.all([leerCatalogos(), leerAnios(), leerSaldos(), leerHayPrueba()]);
  const hoy = hoyLima();
  const corte = leerCorte(sp, anios, hoy);
  const { anio } = corte;
  const { meses, enCurso } = mesesDelInforme(corte, hoy);
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const negocios = cat.negocios.filter((n) => n.activo);

  const [filas, ...porNegocio] = await Promise.all([leerPyg(anio - 1, anio, null), ...negocios.map((n) => leerPyg(anio - 1, anio, n.id))]);
  const anual = calcularResultado(filas, lineas, anio);
  const act = recortar(anual, meses);
  const previoCompleto = recortar(calcularResultado(filas, lineas, anio - 1), meses);
  // Un mes en curso no se compara contra uno completo
  const ant = !enCurso && total(previoCompleto.ingresos) ? previoCompleto : null;
  const unidades: (UnidadNegocio & { color: string })[] = negocios.map((n, i) => ({
    nombre: n.nombre, color: n.color,
    act: recortar(calcularResultado(porNegocio[i], lineas, anio), meses), ant: recortar(calcularResultado(porNegocio[i], lineas, anio - 1), meses),
  }));

  const ventas = total(act.ingresos);
  const deVentas = (r: Resultado, k: "utilidadBruta" | "utilidadOperativa" | "utilidadNeta") => ratio(total(r[k]), total(r.ingresos));
  const primo = (r: Resultado) => ratio(total(r.proveedores) + total(r.costoLaboral), total(r.ingresos));
  const activas = new Set(cat.cuentas.filter((c) => c.moneda === "PEN" && c.tipo !== "por_cobrar").map((c) => c.id));
  const disponible = saldos.filter((s) => activas.has(s.cuenta_id)).reduce((s, c) => s + c.saldo, 0);
  const hallazgos = comentar({ act, ant, lineas, parametros: cat.parametros, unidades, disponible, anio }).slice(0, 6);
  const equilibrio = puntoEquilibrio(act);

  // ---- Indicadores principales ----
  const dinero = (nombre: string, k: "ingresos" | "utilidadBruta" | "utilidadOperativa" | "utilidadNeta") => {
    const a = total(act[k]);
    const b = ant ? total(ant[k]) : null;
    return { nombre, valor: enteros(a), delta: b === null ? null : variacion(a, b), texto: b === null ? "" : pctSigno(variacion(a, b)), pie: k === "ingresos" ? (b === null ? "" : `${anio - 1}: ${enteros(b)}`) : `${pct(ratio(a, ventas))} de los ingresos` };
  };
  const primoA = primo(act);
  const primoB = ant ? primo(ant) : null;
  const indicadores = [
    dinero("Ingresos", "ingresos"), dinero("Utilidad bruta", "utilidadBruta"), dinero("Utilidad operativa", "utilidadOperativa"), dinero("Utilidad neta", "utilidadNeta"),
    { nombre: "Costo primo", valor: pct(primoA), delta: primoA !== null && primoB !== null ? primoB - primoA : null, texto: primoA !== null && primoB !== null ? puntos(primoA - primoB) : "", pie: `Meta: hasta ${pct(cat.parametros.meta_prime_cost ?? 0.65, 0)}` },
    {
      nombre: "Equilibrio operativo mensual", valor: equilibrio.peMensual === null ? "—" : enteros(equilibrio.peMensual), delta: equilibrio.holgura, texto: equilibrio.holgura === null ? "" : pctSigno(equilibrio.holgura),
      pie: "ventas sobre el equilibrio",
    },
  ];

  // ---- Utilidades mes a mes (el año completo, para ver la evolución) ----
  const visibles = anual.mesesConDatos;
  const mesHoy = Number(hoy.slice(5, 7));
  const esEnCurso = (m: number) => anio === Number(hoy.slice(0, 4)) && m === mesHoy;
  const serie = (k: "utilidadBruta" | "utilidadOperativa" | "utilidadNeta") => MESES_CORTOS.map((_, i) => (visibles.includes(i + 1) && !esEnCurso(i + 1) && anual.ingresos[i] ? anual[k][i] / anual.ingresos[i] : null));

  // ---- Estado de resultados resumido ----
  const rubros = (r: Resultado) => new Map(gastoPorRubro(r, lineas).map((x) => [x.nombre, -x.valor]));
  const ra = rubros(act);
  const rb = ant ? rubros(ant) : null;
  const grupoDe = (r: Resultado, g: string) => lineas.filter((l) => l.grupo === g).reduce((s, l) => s + total(r.lineas[l.codigo] ?? []), 0);
  const filasPyg: { nombre: string; a: number; b: number | null; fuerte?: boolean }[] = [
    { nombre: "Ingresos netos", a: ventas, b: ant ? total(ant.ingresos) : null, fuerte: true },
    { nombre: "Costo de ventas", a: grupoDe(act, "costo_ventas"), b: ant ? grupoDe(ant, "costo_ventas") : null },
    { nombre: "Utilidad bruta", a: total(act.utilidadBruta), b: ant ? total(ant.utilidadBruta) : null, fuerte: true },
    { nombre: "Gastos operativos", a: grupoDe(act, "gasto_operativo"), b: ant ? grupoDe(ant, "gasto_operativo") : null },
    { nombre: "Utilidad operativa", a: total(act.utilidadOperativa), b: ant ? total(ant.utilidadOperativa) : null, fuerte: true },
    { nombre: "Gastos no operativos", a: grupoDe(act, "no_operativo"), b: ant ? grupoDe(ant, "no_operativo") : null },
    { nombre: "Impuestos", a: total(act.utilidadNeta) - total(act.antesImpuesto), b: ant ? total(ant.utilidadNeta) - total(ant.antesImpuesto) : null },
    { nombre: "Utilidad neta", a: total(act.utilidadNeta), b: ant ? total(ant.utilidadNeta) : null, fuerte: true },
  ];
  const partidas = ["Proveedores", "Planillas y beneficios"].map((n) => ({ nombre: n, a: ra.get(n) ?? 0, b: rb ? (rb.get(n) ?? 0) : null }));
  const ventasB = ant ? total(ant.ingresos) : 0;
  const filaPyg = (f: { nombre: string; a: number; b: number | null; fuerte?: boolean }, deta = false) => {
    const d = f.b === null ? null : f.a - f.b;
    return (
      <tr key={f.nombre} className={cx("border-b border-borde/70", f.fuerte && "bg-superficie-2 font-semibold")}>
        <th scope="row" className={cx("px-5 py-2 text-left", f.fuerte ? "font-semibold text-tinta" : "font-normal text-tinta-2", deta && "pl-9 text-[13px]")}>{f.nombre}</th>
        <td className={td}>{enteros(f.a, false)}</td>
        <td className={cx(td, "text-tinta-2")}>{pct(ratio(f.a, ventas))}</td>
        <td className={cx(td, "text-tinta-2")}>{f.b === null ? "—" : enteros(f.b, false)}</td>
        <td className={cx(td, "text-tinta-2")}>{f.b === null ? "—" : pct(ratio(f.b, ventasB))}</td>
        <td className={cx(td, "font-medium", tono(d))}>{d === null ? "—" : conSigno(d)}</td>
        <td className={cx(td, tono(d))}>{f.b === null ? "—" : pctSigno(variacion(f.a, f.b))}</td>
      </tr>
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Informe ejecutivo</h1>
          <p className="mt-1 text-sm text-tinta-2">
            Corporación Las Flores, consolidado · {nombreMeses(meses, anio)}{enCurso ? " (en curso)" : ant ? ` frente a ${nombreMeses(meses, anio - 1).toLowerCase()}` : ""} · en soles
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SelectorCorte corte={corte} anios={anios} ruta="/indicadores" params={sp} hoy={hoy} />
          <span className="no-imprimir"><BotonImprimir /></span>
        </div>
      </header>
      {hayPrueba && <NotaPrueba />}

      {/* Mensaje principal e indicadores */}
      <Tarjeta className="overflow-hidden">
        <p className="max-w-4xl px-6 py-5 text-lg font-semibold leading-snug text-balance">{titular(act, ant, anio)}</p>
        <dl className="grid border-t border-borde sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {indicadores.map((k) => (
            <div key={k.nombre} className="border-b border-r border-borde px-6 py-4 2xl:border-b-0">
              <dt className="text-[13px] font-medium text-tinta-2">{k.nombre}</dt>
              <dd className="cifra mt-1 text-[22px] font-bold leading-tight tracking-tight">{k.valor}</dd>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 text-[13px]">
                {k.texto && <span className={cx("cifra font-semibold", tono(k.delta))}>{k.texto}</span>}
                <span className="text-tinta-3">{k.pie}</span>
              </dd>
            </div>
          ))}
        </dl>
      </Tarjeta>

      {/* Utilidades mes a mes */}
      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Utilidad bruta, operativa y neta, ${anio}`} descripcion="Como porcentaje de los ingresos de cada mes" />
        <div className="px-5 pt-5">
          <GraficoLineas
            titulo={`Márgenes de utilidad por mes, ${anio}`}
            unidad="porcentaje"
            alto={250}
            etiquetas={MESES_CORTOS}
            series={[
              { nombre: "Utilidad bruta", color: "#8494a9", valores: serie("utilidadBruta") },
              { nombre: "Utilidad operativa", color: "#2459d6", valores: serie("utilidadOperativa") },
              { nombre: "Utilidad neta", color: "#0f172a", valores: serie("utilidadNeta") },
            ]}
          />
        </div>
        <div className="desplazable mt-3 overflow-x-auto border-t border-borde">
          <table className="w-full min-w-[1080px] text-[13px]">
            <thead>
              <tr>
                <th className={cx(th, "pl-5 text-left")}>Miles de soles</th>
                {MESES_CORTOS.map((m, i) => <th key={m} className={cx(th, "text-right")}>{m}{esEnCurso(i + 1) ? " *" : ""}</th>)}
                <th className={cx(th, "pr-5 text-right")}>Año</th>
              </tr>
            </thead>
            <tbody>
              {([["Ingresos", "ingresos"], ["Utilidad bruta", "utilidadBruta"], ["Utilidad operativa", "utilidadOperativa"], ["Utilidad neta", "utilidadNeta"]] as const).map(([n, k]) => (
                <FilaMeses key={k} nombre={n} valores={anual[k]} ventas={anual.ingresos} visibles={visibles} conMargen={k !== "ingresos"} />
              ))}
            </tbody>
          </table>
        </div>
        {visibles.some(esEnCurso) && <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">* Mes en curso, con lo registrado hasta hoy. No entra en el gráfico ni en las comparaciones contra {anio - 1}.</p>}
      </Tarjeta>

      {/* Qué explica el cambio */}
      {ant && (
        <Tarjeta>
          <TituloTarjeta titulo={`De la utilidad neta de ${anio - 1} a la de ${anio}`} descripcion="Aporte de cada rubro: en verde lo que sumó utilidad, en rojo lo que restó" />
          <div className="p-5"><GraficoPuente titulo={`Puente de utilidad neta ${anio - 1} a ${anio}`} pasos={puente(act, ant, lineas, anio)} /></div>
        </Tarjeta>
      )}

      <div className="grid items-start gap-5 2xl:grid-cols-2">
        <Tarjeta className="overflow-hidden">
          <TituloTarjeta titulo="Estado de resultados resumido" descripcion={nombreMeses(meses, anio)} />
          <div className="desplazable overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr>
                  <th className={cx(th, "pl-5 text-left")}>Soles</th><th className={cx(th, "text-right")}>{anio}</th><th className={cx(th, "text-right")}>% ingr.</th>
                  <th className={cx(th, "text-right")}>{anio - 1}</th><th className={cx(th, "text-right")}>% ingr.</th><th className={cx(th, "text-right")}>Variación</th><th className={cx(th, "text-right")}>%</th>
                </tr>
              </thead>
              <tbody>{filasPyg.map((f) => filaPyg(f))}</tbody>
              <tbody>
                <tr><th colSpan={7} scope="rowgroup" className="px-5 pb-1 pt-4 text-left text-xs font-semibold text-tinta-3">Principales partidas</th></tr>
                {partidas.map((f) => filaPyg(f))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-borde px-5 py-2.5 text-xs text-tinta-3">Variación en verde: a favor de la utilidad. En rojo: en contra.</p>
        </Tarjeta>

        <Tarjeta className="overflow-hidden">
          <TituloTarjeta titulo="Unidades de negocio" descripcion={nombreMeses(meses, anio)} />
          <div className="desplazable overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr>
                  <th className={cx(th, "pl-5 text-left")}>Unidad</th><th className={cx(th, "text-right")}>Ingresos</th><th className={cx(th, "text-right")}>Particip.</th><th className={cx(th, "text-right")}>Crecim.</th>
                  <th className={cx(th, "text-right")}>M. operativo</th><th className={cx(th, "text-right")}>Utilidad neta</th><th className={cx(th, "text-right")}>M. neto</th>
                </tr>
              </thead>
              <tbody>
                {[...unidades, { nombre: "Consolidado", color: "", act, ant: previoCompleto }].map((u) => {
                  const v = total(u.act.ingresos);
                  const c = ant ? variacion(v, total(u.ant.ingresos)) : null;
                  return (
                    <tr key={u.nombre} className={cx("border-b border-borde/70", !u.color && "bg-superficie-2 font-semibold")}>
                      <th scope="row" className="px-5 py-2.5 text-left font-medium">{u.nombre}</th>
                      <td className={td}>{v ? enteros(v, false) : "—"}</td>
                      <td className={cx(td, "text-tinta-2")}>{v ? pct(ratio(v, ventas)) : "—"}</td>
                      <td className={cx(td, tono(c))}>{v ? pctSigno(c) : "—"}</td>
                      <td className={td}>{v ? pct(deVentas(u.act, "utilidadOperativa")) : "—"}</td>
                      <td className={cx(td, total(u.act.utilidadNeta) < 0 && "text-peligro")}>{enteros(total(u.act.utilidadNeta), false)}</td>
                      <td className={td}>{v ? pct(deVentas(u.act, "utilidadNeta")) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      </div>

      {/* Comentario */}
      {hallazgos.length > 0 && (
        <Tarjeta>
          <TituloTarjeta titulo="Análisis del periodo" descripcion="Calculado con las cifras de este informe, de mayor a menor efecto en la utilidad" />
          <ol className="divide-y divide-borde">
            {hallazgos.map((h, i) => (
              <li key={h.titulo} className="grid gap-x-6 gap-y-1 px-5 py-4 md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.6fr)]">
                <span className="cifra text-sm font-semibold text-tinta-3">{i + 1}</span>
                <div>
                  <p className="font-semibold">{h.titulo}</p>
                  <p className={cx("text-xs font-semibold", h.tono === "favorable" ? "text-exito" : h.tono === "desfavorable" ? "text-peligro" : "text-tinta-3")}>
                    {h.tono === "favorable" ? "▲ A favor" : h.tono === "desfavorable" ? "▼ En contra" : "● Informativo"}
                  </p>
                </div>
                <div className="max-w-[70ch] text-sm text-tinta-2">
                  <p>{h.texto}</p>
                  {h.accion && <p className="mt-1 font-medium text-tinta">{h.accion}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Tarjeta>
      )}
      <p className="text-xs text-tinta-3">Emitido el {fechaLarga(hoy).toLowerCase()} con lo registrado hasta el momento. Confidencial, uso interno de gerencia.</p>
    </div>
  );
}

function FilaMeses({ nombre, valores, ventas, visibles, conMargen }: { nombre: string; valores: number[]; ventas: number[]; visibles: number[]; conMargen: boolean }) {
  const miles = (v: number) => `${v < 0 ? "−" : ""}${(Math.abs(v) / 1000).toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  const hay = (i: number) => visibles.includes(i + 1);
  return (
    <>
      <tr className={cx("font-semibold", !conMargen && "border-b border-borde/70")}>
        <th scope="row" className="px-5 pb-1 pt-2 text-left font-semibold">{nombre}</th>
        {valores.map((v, i) => <td key={i} className={cx("cifra px-3 pb-1 pt-2 text-right", hay(i) && v < 0 && "text-peligro")}>{hay(i) ? miles(v) : "—"}</td>)}
        <td className={cx("cifra px-3 pb-1 pr-5 pt-2 text-right", total(valores) < 0 && "text-peligro")}>{miles(total(valores))}</td>
      </tr>
      {conMargen && (
        <tr className="border-b border-borde/70 text-tinta-3">
          <th scope="row" className="px-5 pb-2 text-left text-xs font-normal">% de los ingresos</th>
          {valores.map((v, i) => <td key={i} className="cifra px-3 pb-2 text-right text-xs">{hay(i) ? pct(ratio(v, ventas[i])) : "—"}</td>)}
          <td className="cifra px-3 pb-2 pr-5 text-right text-xs">{pct(ratio(total(valores), total(ventas)))}</td>
        </tr>
      )}
    </>
  );
}
