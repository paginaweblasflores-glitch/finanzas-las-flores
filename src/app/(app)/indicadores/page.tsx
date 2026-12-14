import type { Metadata } from "next";
import { BotonImprimir } from "@/components/boton-imprimir";
import { GraficoLineas } from "@/components/graficos/lineas";
import { GraficoPuente } from "@/components/graficos/puente";
import { SelectorCorte } from "@/components/selector-corte";
import { AvisoGastos, SelectorEmpresa, SinRegistros } from "@/components/selector-empresa";
import { FilaPlegable, SeccionPlegable } from "@/components/plegable";
import { EncabezadoPagina, Indicadores, tabla, Tarjeta, TituloTarjeta, type Indicador } from "@/components/ui";
import { ChartNoAxesColumnIncreasing, CircleDollarSign, Landmark, Store } from "lucide-react";
import { leerAnios, leerCatalogos, leerPyg, leerSaldos } from "@/lib/cache";
import { leerCorte } from "@/lib/corte";
import {
  calcularResultado, comentar, enteros, mesesDelInforme, nombreMeses, pct, puente, puntos, recortar, titular, total, variacion, type UnidadNegocio,
  anioInicial,
} from "@/lib/ejecutivo";
import { gastosSinRegistrar, leerEmpresa } from "@/lib/empresa";
import { mesesParciales, puntoEquilibrio, ratio, soloCompletos, type Resultado } from "@/lib/pyg";
import { exigirModulo } from "@/lib/sesion";
import { cx, fechaLarga, hoyLima, MESES_CORTOS } from "@/lib/utils";

export const metadata: Metadata = { title: "Informe ejecutivo" };

export default function PaginaIndicadores({ searchParams }: PageProps<"/indicadores">) {
  return <Contenido searchParams={searchParams} />;
}

const { th, td } = tabla;
const tono = (v: number | null) => (v === null || Math.abs(v) < 0.0005 ? "text-tinta-3" : v > 0 ? "text-exito" : "text-peligro");
const conSigno = (v: number) => `${v > 0 ? "+" : ""}${enteros(v, false)}`;
const pctSigno = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${pct(v)}`);

/**
 * Informe ejecutivo de la empresa elegida (o de todas), con el orden de un informe de directorio:
 * mensaje principal → cuatro cifras contra el año anterior → utilidades mes a mes → resultado resumido y negocios.
 * Lo demás (cifras por mes, qué explica el cambio, análisis) se abre solo si se quiere ver.
 */
async function Contenido({ searchParams }: { searchParams: PageProps<"/indicadores">["searchParams"] }) {
  await exigirModulo("indicadores");
  const sp = (await searchParams) as Record<string, string | undefined>;
  const [cat, anios, saldos] = await Promise.all([leerCatalogos(), leerAnios(), leerSaldos()]);
  const hoy = hoyLima();
  const lineas = cat.lineas.filter((l) => l.grupo !== "fuera");
  const negocios = cat.negocios.filter((n) => n.activo);
  const empresa = leerEmpresa(sp, cat.negocios);
  const corte = leerCorte(sp, anios, hoy, anioInicial(await leerPyg(Math.min(...anios), Math.max(...anios), empresa.id), lineas, anios, hoy));
  const { anio } = corte;
  const { meses, enCurso } = mesesDelInforme(corte, hoy);

  const [filasTodas, ...porNegocio] = await Promise.all([leerPyg(anio - 1, anio, null), ...negocios.map((n) => leerPyg(anio - 1, anio, n.id))]);
  const filas = empresa.id === null ? filasTodas : porNegocio[negocios.findIndex((n) => n.id === empresa.id)];
  const registrado = calcularResultado(filas, lineas, anio);
  const anual = soloCompletos(registrado);
  const parciales = mesesParciales(registrado).filter((p) => meses.includes(p.mes));
  const act = recortar(anual, meses);
  const previoCompleto = recortar(soloCompletos(calcularResultado(filas, lineas, anio - 1)), meses);
  // Un mes en curso no se compara contra uno completo
  const ant = !enCurso && total(previoCompleto.ingresos) ? previoCompleto : null;
  // Los negocios y el total usan los mismos meses, para que la suma cuadre
  const juntas = recortar(soloCompletos(calcularResultado(filasTodas, lineas, anio)), meses);
  const juntasAntes = recortar(soloCompletos(calcularResultado(filasTodas, lineas, anio - 1)), meses);
  const unidades: (UnidadNegocio & { color: string })[] = negocios.map((n, i) => ({
    nombre: n.nombre, color: n.color,
    act: recortar(calcularResultado(porNegocio[i], lineas, anio), juntas.mesesConDatos), ant: recortar(calcularResultado(porNegocio[i], lineas, anio - 1), juntasAntes.mesesConDatos),
  }));

  const ventas = total(act.ingresos);
  const deVentas = (r: Resultado, k: "utilidadBruta" | "utilidadOperativa" | "utilidadNeta") => ratio(total(r[k]), total(r.ingresos));
  const primo = (r: Resultado) => ratio(total(r.proveedores) + total(r.costoLaboral), total(r.ingresos));
  const activas = new Set(cat.cuentas.filter((c) => c.moneda === "PEN" && c.tipo !== "por_cobrar").map((c) => c.id));
  const disponible = saldos.filter((s) => activas.has(s.cuenta_id)).reduce((s, c) => s + c.saldo, 0);
  const hallazgos = comentar({ act, ant, lineas, parametros: cat.parametros, unidades: empresa.id === null ? unidades : [], disponible: empresa.id === null ? disponible : null, anio }).slice(0, 6);
  const equilibrio = puntoEquilibrio(act);

  // ---- Las cuatro cifras principales ----
  const dinero = (nombre: string, k: "ingresos" | "utilidadBruta" | "utilidadOperativa" | "utilidadNeta", color: Indicador["color"], icono: Indicador["icono"]): Indicador => {
    const a = total(act[k]);
    const d = ant ? variacion(a, total(ant[k])) : null;
    return {
      nombre, color, icono, valor: enteros(a), cambio: d === null ? undefined : `${pct(Math.abs(d))} ${d >= 0 ? "más" : "menos"} que en ${anio - 1}`, aFavor: d === null ? null : d >= 0,
      pie: k === "ingresos" ? undefined : `${pct(ratio(a, ventas))} de los ingresos`,
    };
  };
  const principales = [
    dinero("Ingresos totales", "ingresos", "ingresos", CircleDollarSign), dinero("Utilidad bruta", "utilidadBruta", "bruta", Store),
    dinero("Utilidad operativa", "utilidadOperativa", "operativa", ChartNoAxesColumnIncreasing), dinero("Utilidad neta", "utilidadNeta", "neta", Landmark),
  ];
  const primoA = primo(act);
  const primoB = ant ? primo(ant) : null;
  const otros = [
    { nombre: "Costo primo", valor: pct(primoA), delta: primoA !== null && primoB !== null ? primoB - primoA : null, texto: primoA !== null && primoB !== null ? puntos(primoA - primoB) : "", pie: `Proveedores y planilla sobre los ingresos. Meta: hasta ${pct(cat.parametros.meta_prime_cost ?? 0.65, 0)}` },
    { nombre: "Equilibrio operativo mensual", valor: equilibrio.peMensual === null ? "—" : enteros(equilibrio.peMensual), delta: equilibrio.holgura, texto: pctSigno(equilibrio.holgura), pie: "de ventas sobre lo mínimo para no perder" },
  ];

  // ---- Utilidades mes a mes (el año completo, para ver la evolución) ----
  const visibles = anual.mesesConDatos;
  const mesHoy = Number(hoy.slice(5, 7));
  const esEnCurso = (m: number) => anio === Number(hoy.slice(0, 4)) && m === mesHoy;
  const serie = (k: "utilidadBruta" | "utilidadOperativa" | "utilidadNeta") => MESES_CORTOS.map((_, i) => (visibles.includes(i + 1) && !esEnCurso(i + 1) && anual.ingresos[i] ? anual[k][i] / anual.ingresos[i] : null));

  // ---- Estado de resultados resumido: cinco cifras; al abrir una, sus líneas ----
  const ventasB = ant ? total(ant.ingresos) : 0;
  const celdas = (a: number, b: number | null, clase: string, oscura = false, conPct = true) => {
    const d = b === null ? null : a - b;
    const color = d === null || Math.abs(d) < 0.5 ? "" : oscura ? (d > 0 ? "text-[#8ce0a3]" : "text-neta-peligro") : tono(d);
    const tenue = oscura ? "text-neta-tenue" : "text-tinta-3";
    return (
      <>
        <td className={clase}>{enteros(a, false)}{conPct && <span className={cx("block text-xs font-normal", tenue)}>{pct(ratio(a, ventas))}</span>}</td>
        <td className={cx(clase, "font-normal max-sm:hidden", oscura ? "text-neta-tenue" : "text-tinta-2")}>{b === null ? "—" : <>{enteros(b, false)}{conPct && <span className={cx("block text-xs", tenue)}>{pct(ratio(b, ventasB))}</span>}</>}</td>
        <td className={cx(clase, color)}>{d === null || b === null ? "—" : <>{conSigno(d)}{conPct && <span className="block text-xs font-normal">{pctSigno(variacion(a, b))}</span>}</>}</td>
      </>
    );
  };
  const resumen = ([
    ["Ingresos totales", "ingresos", "ingresos", "var(--color-ingresos)"], ["Utilidad bruta", "utilidadBruta", "costo_ventas", "var(--color-bruta)"],
    ["Utilidad operativa", "utilidadOperativa", "gasto_operativo", "var(--color-operativa)"], ["Utilidad antes de impuesto", "antesImpuesto", "no_operativo", "var(--color-antes)"],
    ["Utilidad neta", "utilidadNeta", "impuesto", "var(--color-neta-tenue)"],
  ] as const).map(([nombre, k, grupo, color]) => ({
    nombre, color, neta: k === "utilidadNeta", a: total(act[k]), b: ant ? total(ant[k]) : null,
    lineas: lineas.filter((l) => l.grupo === grupo).map((l) => ({ nombre: l.nombre, a: total(act.lineas[l.codigo] ?? []), b: ant ? total(ant.lineas[l.codigo] ?? []) : null })).filter((l) => Math.abs(l.a) >= 0.5 || Math.abs(l.b ?? 0) >= 0.5),
  }));

  const encabezado = (
    <EncabezadoPagina
      titulo="Informe ejecutivo"
      descripcion={<>{empresa.nombre} · {nombreMeses(meses, anio)}{enCurso ? " (en curso)" : ant ? ` frente a ${nombreMeses(meses, anio - 1).toLowerCase()}` : ""} · en soles</>}
      acciones={
        <>
          <SelectorEmpresa empresa={empresa} negocios={negocios} ruta="/indicadores" params={sp} />
          <SelectorCorte corte={corte} anios={anios} ruta="/indicadores" params={sp} hoy={hoy} />
          <span className="no-imprimir"><BotonImprimir /></span>
        </>
      }
    />
  );
  if (!anual.mesesConDatos.length) return <div className="space-y-5">{encabezado}<SinRegistros empresa={empresa} anio={anio} parciales={parciales} /></div>;

  return (
    <div className="space-y-5">
      {encabezado}

      {/* Mensaje principal y las cuatro cifras */}
      <p className="max-w-4xl text-lg font-semibold leading-snug">{titular(act, ant, anio)}</p>
      {anio === Number(hoy.slice(0, 4)) && <AvisoGastos faltan={gastosSinRegistrar(cat, saldos, empresa)} />}
      <Indicadores lista={principales} />

      {/* Utilidades mes a mes */}
      <Tarjeta className="overflow-hidden">
        <TituloTarjeta titulo={`Utilidad bruta, operativa y neta, ${anio}`} descripcion="Como porcentaje de los ingresos de cada mes" />
        <div className="p-5">
          <GraficoLineas
            titulo={`Márgenes de utilidad por mes, ${anio}`}
            unidad="porcentaje"
            alto={250}
            etiquetas={MESES_CORTOS}
            series={[
              { nombre: "Utilidad bruta", color: "#0d8f7a", valores: serie("utilidadBruta") },
              { nombre: "Utilidad operativa", color: "#7c3aed", valores: serie("utilidadOperativa") },
              { nombre: "Utilidad neta", color: "#12294a", valores: serie("utilidadNeta") },
            ]}
          />
        </div>
        <SeccionPlegable dentro titulo="Cifras de cada mes" descripcion="En miles de soles">
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[1080px] text-sm">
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
        </SeccionPlegable>
      </Tarjeta>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Tarjeta className="overflow-hidden">
          <TituloTarjeta titulo="Resultado resumido" descripcion="En soles y como porcentaje de los ingresos" />
          <div className="desplazable overflow-x-auto">
            <table className="w-full text-sm sm:min-w-[520px]">
              <thead><tr><th className={cx(th, "text-left")}>Concepto</th><th className={cx(th, "text-right")}>{anio}</th><th className={cx(th, "text-right max-sm:hidden")}>{anio - 1}</th><th className={cx(th, "text-right")}>Cambio</th></tr></thead>
              <tbody>
                {resumen.map((f) => (
                  <FilaPlegable
                    key={f.nombre}
                    titulo={f.nombre}
                    color={f.color}
                    className={f.neta ? "bg-neta text-white hover:bg-[#1b3a66]" : undefined}
                    celdas={celdas(f.a, f.b, cx(td, "font-bold"), f.neta)}
                    detalle={f.lineas.length > 0 && f.lineas.map((l) => (
                      <tr key={l.nombre} className={tabla.filaDetalle}><th scope="row" className={tabla.thDetalle}>{l.nombre}</th>{celdas(l.a, l.b, tabla.tdDetalle, false, false)}</tr>
                    ))}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>

        <Tarjeta className="overflow-hidden">
          <TituloTarjeta titulo="Por negocio" descripcion="Cuánto vende y cuánto deja cada uno" />
          <div className="desplazable overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead><tr><th className={cx(th, "text-left")}>Negocio</th><th className={cx(th, "text-right")}>Ingresos</th><th className={cx(th, "text-right")}>Utilidad neta</th><th className={cx(th, "text-right")}>Margen neto</th></tr></thead>
              <tbody>
                {[...unidades, { nombre: "Consolidado", color: "", act: juntas, ant: juntasAntes }].map((u) => {
                  const v = total(u.act.ingresos);
                  const n = total(u.act.utilidadNeta);
                  const c = !enCurso ? variacion(v, total(u.ant.ingresos)) : null;
                  const suma = !u.color;
                  return (
                    <FilaPlegable
                      key={u.nombre}
                      titulo={u.nombre}
                      color={u.color || undefined}
                      className={suma ? "bg-neta text-white hover:bg-[#1b3a66]" : undefined}
                      celdas={<><td className={cx(td, "font-semibold")}>{v ? enteros(v, false) : "—"}</td><td className={cx(td, "font-bold", n < 0 && (suma ? "text-neta-peligro" : "text-peligro"))}>{n ? enteros(n, false) : "—"}</td><td className={td}>{v ? pct(deVentas(u.act, "utilidadNeta")) : "—"}</td></>}
                      detalle={v > 0 && [
                        ["Parte de los ingresos de la corporación", pct(ratio(v, total(juntas.ingresos))), ""],
                        [`Crecimiento frente a ${anio - 1}`, pctSigno(c), tono(c)],
                        ["Margen operativo", pct(deVentas(u.act, "utilidadOperativa")), ""],
                      ].map(([t, x, color]) => (
                        <tr key={t} className={tabla.filaDetalle}><th scope="row" colSpan={3} className={tabla.thDetalle}>{t}</th><td className={cx(tabla.tdDetalle, "font-semibold", color)}>{x}</td></tr>
                      ))}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </Tarjeta>
      </div>

      {/* Detalle para quien quiera ver más */}
      {ant && (
        <SeccionPlegable titulo={`Qué cambió entre ${anio - 1} y ${anio}`} descripcion="Lo que sumó (verde) y lo que restó (rojo) a la utilidad neta">
          <div className="p-5"><GraficoPuente titulo={`Puente de utilidad neta ${anio - 1} a ${anio}`} pasos={puente(act, ant, lineas, anio)} /></div>
        </SeccionPlegable>
      )}
      {hallazgos.length > 0 && (
        <SeccionPlegable titulo="Análisis y recomendaciones" descripcion={`${hallazgos.length} puntos, de mayor a menor efecto en la utilidad`}>
          <ol className="divide-y divide-borde">
            {hallazgos.map((h, i) => (
              <li key={h.titulo} className="grid gap-x-6 gap-y-1 px-5 py-4 md:grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1.6fr)]">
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
        </SeccionPlegable>
      )}
      <SeccionPlegable titulo="Costo primo y punto de equilibrio" descripcion="Qué tan ajustada está la operación">
        <dl className="grid sm:grid-cols-2">
          {otros.map((k) => (
            <div key={k.nombre} className="border-borde px-5 py-4 sm:[&:first-child]:border-r">
              <dt className="text-sm font-semibold text-tinta-2">{k.nombre}</dt>
              <dd className="cifra mt-1 text-xl font-bold">{k.valor}</dd>
              <dd className="mt-1 text-sm text-tinta-3"><span className={cx("cifra font-semibold", tono(k.delta))}>{k.texto}</span> {k.pie}</dd>
            </div>
          ))}
        </dl>
      </SeccionPlegable>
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
