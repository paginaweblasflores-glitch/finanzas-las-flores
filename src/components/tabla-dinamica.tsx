"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { ChevronRight, ClipboardCopy, FoldVertical, LoaderCircle, UnfoldVertical } from "lucide-react";
import { avisar } from "@/components/avisos";
import { Desplegable } from "@/components/desplegable";
import { SeccionPlegable } from "@/components/plegable";
import { FiltroColumna } from "@/components/hoja/filtro-columna";
import type { FilaCubo } from "@/lib/cache";
import { SIN_DETALLE } from "@/lib/hojas";
import { cx, MESES, MESES_CORTOS, monto } from "@/lib/utils";

type Dimension = "tipo" | "flujo" | "concepto" | "detalle1" | "detalle2" | "empresa" | "cuenta" | "mes" | "dia";
type Filtrable = "concepto" | "detalle1" | "empresa" | "flujo";

const TIPOS = ["Ingresos", "Egresos", "Entre cuentas propias"];
const tipoDe = (f: FilaCubo) => (f.traslado ? TIPOS[2] : f.importe < 0 ? TIPOS[1] : TIPOS[0]);

interface Props {
  /** «total»: gerencia, con los dos flujos. */
  flujo: "mayor" | "menor" | "total";
  filas: FilaCubo[];
  /** Los datos vienen sumados por mes: sin día ni nombre. */
  porMes: boolean;
  desde: string;
  hasta: string;
  hoy: string;
  cajaId: number;
  cuentas: { id: number; nombre: string; moneda: "PEN" | "USD"; flujo: "mayor" | "menor"; inicio: number }[];
  empresas: Record<number, string>;
  /** Saldos por cuenta, entre el cierre y la tabla (solo gerencia). */
  dinero?: ReactNode;
}

interface Nodo {
  clave: string;
  texto: string;
  nivel: number;
  total: number;
  valores: Map<string, number>;
  hijos: Map<string, Nodo>;
}

const nuevoNodo = (clave: string, texto: string, nivel: number): Nodo => ({ clave, texto, nivel, total: 0, valores: new Map(), hijos: new Map() });
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "" : v < 0 ? `-${monto(-v)}` : monto(v));
const ultimoDia = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}-${new Date(Date.UTC(a, m, 0)).getUTCDate()}`;

function etiqueta(d: Dimension | "", t: string): string {
  if (d === "mes") return `${MESES_CORTOS[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
  if (d === "dia") return `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}`;
  return t;
}

/** Tabla dinámica como la de Excel: se eligen filas, columnas, valores y filtros; los grupos se abren y cierran. */
export function TablaDinamica({ flujo, filas, porMes, desde, hasta, hoy, cajaId, cuentas, empresas, dinero }: Props) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const menor = flujo === "menor";
  const total = flujo === "total";

  const NOMBRES: Record<Dimension, string> = {
    tipo: "Ingreso o egreso", flujo: "Flujo",
    concepto: "Concepto", detalle1: menor ? "Detalle" : "Detalle 1", detalle2: menor ? "Responsable" : "Detalle 2",
    empresa: "Empresa", cuenta: "Cuenta", mes: "Mes", dia: "Día",
  };
  const disponibles: Dimension[] = total ? ["tipo", "concepto", "detalle1"] : ["concepto", "detalle1"];
  if (!porMes) disponibles.push("detalle2");
  if (!menor) disponibles.push("empresa", "cuenta");
  if (total) disponibles.push("flujo");
  disponibles.push("mes");
  if (!porMes) disponibles.push("dia");
  const filtrables: Filtrable[] = menor ? ["concepto", "detalle1"] : total ? ["empresa", "flujo", "concepto", "detalle1"] : ["empresa", "concepto", "detalle1"];

  const unMes = desde.slice(0, 7) === hasta.slice(0, 7);
  const [grupos, setGrupos] = useState<Dimension[]>(total ? ["tipo", "concepto", "detalle1"] : ["concepto", "detalle1"]);
  const [columna, setColumna] = useState<Dimension | "">(menor ? (unMes ? "" : "mes") : "empresa");
  const [valor, setValor] = useState<"importe" | "cantidad">("importe");
  const [orden, setOrden] = useState<"az" | "monto">(total ? "monto" : "az");
  // La cuenta de la hoja al empezar; «PEN» y «USD» suman todas las cuentas de esa moneda
  const [cuenta, setCuenta] = useState<string>(total ? "PEN" : String(cajaId));
  const [filtros, setFiltros] = useState<Partial<Record<Filtrable, Set<string>>>>({});
  // Gerencia empieza solo con ingresos y egresos; conceptos y detalle se abren
  const [cerrados, setCerrados] = useState<Set<string>>(() => new Set(total ? filas.flatMap((f) => [`/${tipoDe(f)}`, `/${tipoDe(f)}/${f.concepto}`]) : []));
  const [conTraslados, setConTraslados] = useState(false);

  const deCuentas = useMemo(
    () => new Set(cuentas.filter((c) => (cuenta === "PEN" || cuenta === "USD" ? c.moneda === cuenta : c.id === Number(cuenta))).map((c) => c.id)),
    [cuentas, cuenta],
  );
  const moneda = cuentas.find((c) => deCuentas.has(c.id))?.moneda === "USD" ? "US$" : "S/";

  const variasCuentas = cuenta === "PEN" || cuenta === "USD";
  // Viendo todas las cuentas juntas, mover dinero de una a otra no es ingreso ni gasto
  const sinTraslados = total && variasCuentas && !conTraslados;

  // Cada registro con su texto en todas las dimensiones
  const registros = useMemo(() => {
    const datos = new Map(cuentas.map((c) => [c.id, c]));
    return filas.filter((f) => deCuentas.has(f.cuenta) && !(sinTraslados && f.traslado)).map((f) => ({
      tipo: tipoDe(f), flujo: datos.get(f.cuenta)?.flujo === "menor" ? "Flujo menor" : "Flujo mayor",
      concepto: f.concepto, detalle1: f.detalle1 === SIN_DETALLE ? "(en blanco)" : f.detalle1, detalle2: f.detalle2 || "(en blanco)",
      empresa: empresas[f.negocio] ?? "", cuenta: datos.get(f.cuenta)?.nombre ?? "", mes: f.dia.slice(0, 7), dia: f.dia, importe: f.importe, cantidad: f.cantidad,
    }));
  }, [filas, cuentas, deCuentas, empresas, sinTraslados]);

  const { raiz, columnas } = useMemo(() => {
    const r = nuevoNodo("", "", -1);
    const cols = new Set<string>();
    const activos = Object.entries(filtros) as [Filtrable, Set<string>][];
    for (const f of registros) {
      if (!activos.every(([k, s]) => s.has(f[k]))) continue;
      const v = f[valor];
      const c = columna ? f[columna] : "";
      if (columna) cols.add(c);
      let n = r;
      for (let i = -1; i < grupos.length; i++) {
        if (i >= 0) {
          const t = f[grupos[i]];
          let h = n.hijos.get(t);
          if (!h) n.hijos.set(t, (h = nuevoNodo(`${n.clave}/${t}`, t, i)));
          n = h;
        }
        n.total += v;
        if (columna) n.valores.set(c, (n.valores.get(c) ?? 0) + v);
      }
    }
    return { raiz: r, columnas: [...cols].sort((a, b) => a.localeCompare(b, "es", { numeric: true })) };
  }, [registros, filtros, valor, columna, grupos]);

  // Filas a dibujar, respetando lo que está cerrado
  const plano: Nodo[] = [];
  const bajar = (n: Nodo) => {
    const hijos = [...n.hijos.values()].sort((a, b) => (grupos[a.nivel] === "tipo" ? TIPOS.indexOf(a.texto) - TIPOS.indexOf(b.texto) : orden === "monto" ? Math.abs(b.total) - Math.abs(a.total) : a.texto.localeCompare(b.texto, "es", { numeric: true })));
    for (const h of hijos) {
      plano.push(h);
      if (!cerrados.has(h.clave)) bajar(h);
    }
  };
  bajar(raiz);
  const conHijos = (n: Nodo): string[] => [...n.hijos.values()].flatMap((h) => (h.hijos.size ? [h.clave, ...conHijos(h)] : []));
  const alternar = (clave: string) =>
    setCerrados((s) => {
      const x = new Set(s);
      if (x.has(clave)) x.delete(clave);
      else x.add(clave);
      return x;
    });

  const texto = (v: number) => (valor === "cantidad" ? (v ? String(v) : "") : cifra(v));
  const ir = (d: string, h: string) => iniciar(() => router.push(`/resumen?desde=${d}&hasta=${h}`, { scroll: false }));
  const anio = Number(hoy.slice(0, 4));
  const mesCompleto = unMes && desde.endsWith("-01") && hasta === ultimoDia(Number(desde.slice(0, 4)), Number(desde.slice(5, 7)));
  const rangos = [
    { t: "Hoy", d: hoy, h: hoy },
    { t: "Este mes", d: `${hoy.slice(0, 7)}-01`, h: ultimoDia(anio, Number(hoy.slice(5, 7))) },
    { t: "Este año", d: `${anio}-01-01`, h: `${anio}-12-31` },
  ];
  const mesesParaElegir = [anio, anio - 1]
    .flatMap((a) => MESES.map((m, i) => ({ valor: `${a}-${String(i + 1).padStart(2, "0")}`, texto: `${m} ${a}` })).reverse())
    .filter((o) => o.valor <= hoy.slice(0, 7));

  async function copiar() {
    const n = (v: number) => v.toFixed(valor === "cantidad" ? 0 : 2);
    const cab = [grupos.map((g) => NOMBRES[g]).join(" / "), ...columnas.map((c) => etiqueta(columna, c)), "Total general"];
    const cuerpo = [...plano, raiz].map((x) => [
      x === raiz ? "Total general" : "    ".repeat(x.nivel) + etiqueta(grupos[x.nivel], x.texto), ...columnas.map((c) => n(x.valores.get(c) ?? 0)), n(x.total),
    ]);
    try {
      await navigator.clipboard.writeText([cab, ...cuerpo].map((f) => f.join("\t")).join("\n"));
      avisar("Copiado. Péguelo en Excel.");
    } catch {
      avisar("El navegador no permitió copiar.", "error");
    }
  }

  const inicio = cuentas.filter((c) => deCuentas.has(c.id)).reduce((s, c) => s + c.inicio, 0);
  const aparte = total && variasCuentas;
  const suma = (si: (f: FilaCubo) => boolean) => filas.reduce((s, f) => s + (deCuentas.has(f.cuenta) && si(f) ? f.importe : 0), 0);
  const propio = (f: FilaCubo) => aparte && !!f.traslado;
  const entra = suma((f) => f.importe > 0 && !propio(f));
  const sale = suma((f) => f.importe < 0 && !propio(f));
  const traslados = suma(propio);
  const cierre: [string, number][] = [
    ["Saldo anterior", inicio], ["Ingresos", entra], ["Egresos", sale],
    ...(Math.abs(traslados) >= 0.005 ? [["Traslados por cuadrar", traslados] as [string, number]] : []),
    ["Saldo final", inicio + entra + sale + traslados],
  ];

  const elegir = "h-9 w-full rounded-lg border border-borde-fuerte bg-white px-2.5 text-sm";
  const rotulo = "mb-1 block text-xs font-semibold text-tinta-2";
  const botonBarra = "flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium";
  const borde = "border-b border-r border-[#d4d9e1]";

  const campoGrupo = (i: number) => (
    <Desplegable
      key={i}
      aria-label={`Fila ${i + 1}`}
      valor={grupos[i] ?? ""}
      alCambiar={(v) => {
        setCerrados(new Set());
        setGrupos((g) => {
          const n = [...g];
          if (v) n[i] = v as Dimension;
          else n.splice(i);
          return [...new Set(n)];
        });
      }}
      opciones={[
        ...(i > 0 ? [{ valor: "", texto: "(ninguna)" }] : []),
        ...disponibles.filter((d) => d !== columna && !grupos.slice(0, i).includes(d)).map((d) => ({ valor: d, texto: NOMBRES[d] })),
      ]}
      className={elegir}
    />
  );

  const armar = (
    <>
          <div>
            <p className={rotulo}>Filas</p>
            <div className="space-y-1.5">{[0, 1, 2].slice(0, grupos.length + 1).map(campoGrupo)}</div>
          </div>
          <div>
            <p className={rotulo}>Columnas</p>
            <Desplegable
              aria-label="Columnas"
              valor={columna}
              alCambiar={(v) => setColumna(v as Dimension | "")}
              opciones={[
                { valor: "", texto: "(ninguna)" },
                ...disponibles.filter((d) => !grupos.includes(d) && d !== "detalle2" && d !== "concepto").map((d) => ({ valor: d, texto: NOMBRES[d] })),
              ]}
              className={elegir}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className={rotulo}>Valores</p>
              <Desplegable aria-label="Valores" valor={valor} alCambiar={(v) => setValor(v as "importe" | "cantidad")} opciones={[{ valor: "importe", texto: "Suma" }, { valor: "cantidad", texto: "Cantidad" }]} className={elegir} />
            </div>
            <div>
              <p className={rotulo}>Orden</p>
              <Desplegable aria-label="Orden" valor={orden} alCambiar={(v) => setOrden(v as "az" | "monto")} opciones={[{ valor: "az", texto: "A a Z" }, { valor: "monto", texto: "Por monto" }]} className={elegir} />
            </div>
          </div>
    </>
  );
  const filtrar = (
          <div>
            <p className={rotulo}>Filtros</p>
            <ul className="space-y-1.5">
              {filtrables.map((k) => (
                <li key={k} className="flex h-9 items-center justify-between rounded-lg border border-borde-fuerte px-2.5 text-sm">
                  <span>{NOMBRES[k]} <span className="text-tinta-3">{filtros[k] ? `(${filtros[k].size})` : "(todo)"}</span></span>
                  <FiltroColumna
                    titulo={NOMBRES[k]}
                    valores={[...new Set(registros.map((r) => r[k]))].sort((a, b) => a.localeCompare(b, "es"))}
                    marcados={filtros[k] ?? null}
                    alCambiar={(s) => setFiltros((f) => {
                      const n = { ...f };
                      if (s) n[k] = s;
                      else delete n[k];
                      return n;
                    })}
                  />
                </li>
              ))}
            </ul>
          </div>
  );

  return (
    <div className="space-y-4">
      {/* Cierre del periodo */}
      <dl className={cx("grid overflow-hidden rounded-xl border border-borde bg-superficie shadow-tarjeta sm:grid-cols-2", cierre.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4")}>
        {cierre.map(([t, v], i) => (
          <div key={t} title={t === "Traslados por cuadrar" ? "Dinero que salió de una cuenta propia y aún no figura como recibido en otra, o al revés. Si todo está confirmado es cero." : undefined} className={cx("border-b border-r border-borde px-5 py-3", i === cierre.length - 1 && "bg-neta text-white")}>
            <dt className={cx("text-xs font-semibold", i === cierre.length - 1 ? "text-neta-tenue" : "text-tinta-2")}>{t}</dt>
            <dd className={cx("cifra mt-0.5 text-xl font-bold", v < -0.005 && (i === cierre.length - 1 ? "text-neta-peligro" : "text-peligro"))}>{moneda} {cifra(v) || "0.00"}</dd>
          </div>
        ))}
      </dl>
      {dinero}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_268px]">
        {/* La tabla */}
        <section className={cx("min-w-0 overflow-hidden rounded-xl border border-borde bg-white shadow-tarjeta transition-opacity", cargando && "opacity-60")} aria-busy={cargando}>
          <div className="flex flex-wrap items-center gap-2 border-b border-borde px-3 py-2">
            <p className="mr-auto px-1 text-sm font-semibold">
              {valor === "importe" ? "Suma de importe" : "Cantidad de registros"}
              <span className="ml-2 font-normal text-tinta-3">
                {mesCompleto ? `${MESES[Number(desde.slice(5, 7)) - 1]} ${desde.slice(0, 4)}` : desde === hasta ? etiqueta("dia", desde) : `${etiqueta("dia", desde)} al ${etiqueta("dia", hasta)}`}
              </span>
            </p>
            <button type="button" onClick={() => setCerrados(new Set())} className={cx(botonBarra, "text-tinta-2 hover:bg-fondo")}><UnfoldVertical className="size-4" aria-hidden />Expandir</button>
            <button type="button" onClick={() => setCerrados(new Set(conHijos(raiz)))} className={cx(botonBarra, "text-tinta-2 hover:bg-fondo")}><FoldVertical className="size-4" aria-hidden />Contraer</button>
            <button type="button" onClick={copiar} className={cx(botonBarra, "text-primario hover:bg-primario-suave")}><ClipboardCopy className="size-4" aria-hidden />Copiar a Excel</button>
          </div>
          <div className={cx("desplazable max-h-[calc(100dvh-13rem)] overflow-auto", !total && "min-h-[300px]")}>
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-[2]">
                <tr className="font-bold">
                  <th scope="col" className={cx(borde, "sticky left-0 z-[1] min-w-[220px] border-b-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-left")}>{grupos.map((g) => NOMBRES[g]).join(" / ")}</th>
                  {columnas.map((c) => <th key={c} scope="col" className={cx(borde, "whitespace-nowrap border-b-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-right")}>{etiqueta(columna, c)}</th>)}
                  <th scope="col" className={cx(borde, "whitespace-nowrap border-b-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-right")}>Total general</th>
                </tr>
              </thead>
              <tbody>
                {plano.map((n) => {
                  const padre = n.hijos.size > 0;
                  const abierto = !cerrados.has(n.clave);
                  const fuerte = padre && n.nivel === 0 ? "font-semibold" : "font-normal";
                  return (
                    <tr key={n.clave} className={cx("group", fuerte)}>
                      <th scope="row" className={cx(borde, "sticky left-0 z-[1] bg-white py-1.5 pr-3 text-left group-hover:bg-[#f3f7fc]", fuerte)} style={{ paddingLeft: 10 + n.nivel * 20 }}>
                        {padre ? (
                          <button type="button" aria-expanded={abierto} onClick={() => alternar(n.clave)} className="flex items-center gap-1 text-left">
                            <ChevronRight className={cx("size-3.5 shrink-0 text-tinta-3 transition-transform", abierto && "rotate-90")} aria-hidden />
                            {etiqueta(grupos[n.nivel], n.texto)}
                          </button>
                        ) : (
                          <span className="pl-[18px]">{etiqueta(grupos[n.nivel], n.texto)}</span>
                        )}
                      </th>
                      {columnas.map((c) => (
                        <td key={c} className={cx(borde, "cifra whitespace-nowrap px-3 py-1.5 text-right group-hover:bg-[#f3f7fc]", (n.valores.get(c) ?? 0) < 0 && "text-[#c00000]")}>{texto(n.valores.get(c) ?? 0)}</td>
                      ))}
                      <td className={cx(borde, "cifra whitespace-nowrap bg-[#f7f9fc] px-3 py-1.5 text-right font-semibold group-hover:bg-[#eef3fa]", n.total < 0 && "text-[#c00000]")}>{texto(n.total) || "0.00"}</td>
                    </tr>
                  );
                })}
                {!plano.length && <tr><td colSpan={columnas.length + 2} className="px-4 py-10 text-tinta-3">No hay registros con estos filtros en las fechas elegidas.</td></tr>}
              </tbody>
              {plano.length > 0 && (
                <tfoot className="sticky bottom-0 z-[2]">
                  <tr className="font-bold">
                    <th scope="row" className={cx(borde, "sticky left-0 border-t border-t-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-left")}>Total general</th>
                    {columnas.map((c) => <td key={c} className={cx(borde, "cifra whitespace-nowrap border-t border-t-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-right")}>{texto(raiz.valores.get(c) ?? 0)}</td>)}
                    <td className={cx(borde, "cifra whitespace-nowrap border-t border-t-[#9bc2e6] bg-[#ddebf7] px-3 py-2 text-right")}>{texto(raiz.total) || "0.00"}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Campos, como el panel derecho de Excel */}
        <section aria-label="Campos de la tabla dinámica" className="order-first space-y-4 rounded-xl border border-borde bg-superficie p-4 shadow-tarjeta xl:order-none">
          <div>
            <p className={rotulo}>Fechas</p>
            <div className="mb-2 flex gap-1">
              {rangos.map((r) => (
                <button key={r.t} type="button" onClick={() => ir(r.d, r.h)} className={cx("h-8 flex-1 rounded-lg border text-xs font-semibold", desde === r.d && hasta === r.h ? "border-primario bg-primario text-white" : "border-borde-fuerte text-tinta-2 hover:bg-superficie-2")}>
                  {r.t}
                </button>
              ))}
            </div>
            <Desplegable
              aria-label="Mes"
              valor={mesCompleto ? desde.slice(0, 7) : ""}
              marcador="Elegir un mes"
              alCambiar={(v) => ir(`${v}-01`, ultimoDia(Number(v.slice(0, 4)), Number(v.slice(5))))}
              opciones={mesesParaElegir}
              className={elegir}
            />
            <form
              className="mt-2 grid grid-cols-2 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                ir(String(d.get("desde")), String(d.get("hasta")));
              }}
            >
              <label className="text-xs text-tinta-2">Desde<input type="date" name="desde" required defaultValue={desde} className={cx(elegir, "mt-0.5 px-1.5 text-xs")} /></label>
              <label className="text-xs text-tinta-2">Hasta<input type="date" name="hasta" required defaultValue={hasta} className={cx(elegir, "mt-0.5 px-1.5 text-xs")} /></label>
              <button type="submit" className="col-span-2 flex h-8 items-center justify-center gap-2 rounded-lg border border-borde-fuerte text-sm font-semibold text-tinta hover:bg-superficie-2">
                {cargando && <LoaderCircle className="size-4 animate-spin" aria-hidden />}Aplicar fechas
              </button>
            </form>
          </div>

          {!menor && (
            <div>
              <p className={rotulo}>Cuenta</p>
              <Desplegable
                aria-label="Cuenta"
                valor={cuenta}
                alCambiar={setCuenta}
                opciones={(() => {
                  const todas = [{ valor: "PEN", texto: "Todas, en soles" }, { valor: "USD", texto: "Todas, en dólares" }];
                  const una = cuentas.map((c) => ({ valor: String(c.id), texto: c.nombre }));
                  return total ? [...todas, ...una] : [...una, ...todas];
                })()}
                className={elegir}
              />
              {total && variasCuentas && (
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-tinta-2">
                  <input type="checkbox" checked={conTraslados} onChange={(e) => setConTraslados(e.target.checked)} className="size-4 accent-[var(--color-primario)]" />
                  Incluir traslados entre cuentas propias
                </label>
              )}
            </div>
          )}

          {total ? <>{filtrar}<div className="-mx-4 -mb-4"><SeccionPlegable dentro titulo="Cambiar filas y columnas"><div className="space-y-4 p-4">{armar}</div></SeccionPlegable></div></> : <>{armar}{filtrar}</>}
          {porMes && <p className="text-xs text-tinta-3">En rangos de más de tres meses se suma por mes completo, sin {menor ? "responsable" : "detalle 2"} ni día.</p>}
        </section>
      </div>
    </div>
  );
}
