"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { ChevronRight, FileSpreadsheet, FoldVertical, UnfoldVertical } from "lucide-react";
import { Desplegable } from "@/components/desplegable";
import { SeccionPlegable } from "@/components/plegable";
import { FiltroColumna } from "@/components/hoja/filtro-columna";
import type { FilaCubo } from "@/lib/cache";
import { SIN_DETALLE } from "@/lib/hojas";
import { descargar, libroExcel, type FilaExcel } from "@/lib/xlsx";
import { cx, MESES, MESES_CORTOS, monto } from "@/lib/utils";

type Dimension = "tipo" | "flujo" | "concepto" | "detalle1" | "detalle2" | "empresa" | "cuenta" | "mes" | "dia";
type Filtrable = "concepto" | "detalle1" | "flujo";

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
  /** Primer año con registros. */
  desdeAnio: number;
  /** Empresas para elegir con un clic; vacío en la caja menor. */
  negocios: { id: number; codigo: string; nombre: string }[];
  empresaInicial: number | null;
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
export function TablaDinamica({ flujo, filas, porMes, desde, hasta, hoy, desdeAnio, negocios, empresaInicial, cajaId, cuentas, empresas, dinero }: Props) {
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
  if (total && !porMes) disponibles.push("dia");
  const filtrables: Filtrable[] = total ? ["flujo", "concepto"] : ["concepto", "detalle1"];

  const unMes = desde.slice(0, 7) === hasta.slice(0, 7);
  const [grupos, setGrupos] = useState<Dimension[]>(total ? ["tipo", "concepto", "detalle1"] : ["concepto", "detalle1"]);
  const [empresa, setEmpresa] = useState<number | null>(empresaInicial);
  const [columnaElegida, setColumna] = useState<Dimension | "">(menor ? (unMes ? "" : "mes") : "empresa");
  // Con una sola empresa elegida, la columna «Empresa» repetiría el total
  const columna = empresa !== null && columnaElegida === "empresa" ? "" : columnaElegida;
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
    return filas.filter((f) => deCuentas.has(f.cuenta) && (empresa === null || f.negocio === empresa) && !(sinTraslados && f.traslado)).map((f) => ({
      tipo: tipoDe(f), flujo: datos.get(f.cuenta)?.flujo === "menor" ? "Flujo menor" : "Flujo mayor",
      concepto: f.concepto, detalle1: f.detalle1 === SIN_DETALLE ? "(en blanco)" : f.detalle1, detalle2: f.detalle2?.toUpperCase() || "(en blanco)",
      empresa: empresas[f.negocio] ?? "", cuenta: datos.get(f.cuenta)?.nombre ?? "", mes: f.dia.slice(0, 7), dia: f.dia, importe: f.importe, cantidad: f.cantidad,
    }));
  }, [filas, cuentas, deCuentas, empresas, empresa, sinTraslados]);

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
  const ordenar = (n: Nodo) => [...n.hijos.values()].sort((a, b) => (grupos[a.nivel] === "tipo" ? TIPOS.indexOf(a.texto) - TIPOS.indexOf(b.texto) : orden === "monto" ? Math.abs(b.total) - Math.abs(a.total) : a.texto.localeCompare(b.texto, "es", { numeric: true })));
  const bajar = (n: Nodo) => {
    for (const h of ordenar(n)) {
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
  const direccion = (d: string, h: string, e: number | null) => {
    const codigo = negocios.find((n) => n.id === e)?.codigo ?? (total ? "todas" : null);
    return `/resumen?desde=${d}&hasta=${h}${codigo ? `&empresa=${codigo}` : ""}`;
  };
  const ir = (d: string, h: string) => iniciar(() => router.push(direccion(d, h, empresa), { scroll: false }));
  const elegirEmpresa = (e: number | null) => {
    setEmpresa(e);
    window.history.replaceState(null, "", direccion(desde, hasta, e));
  };
  const anioVisto = Number(desde.slice(0, 4));
  const mesCompleto = unMes && desde.endsWith("-01") && hasta === ultimoDia(anioVisto, Number(desde.slice(5, 7)));
  const anioCompleto = desde === `${anioVisto}-01-01` && hasta === `${anioVisto}-12-31`;
  const irAMes = (a: number, m: string) => {
    const p = `${a}-${m}`;
    if (m === "anio" || p > hoy.slice(0, 7)) ir(`${a}-01-01`, `${a}-12-31`);
    else ir(`${p}-01`, ultimoDia(a, Number(m)));
  };
  const textoPeriodo = mesCompleto ? `${MESES[Number(desde.slice(5, 7)) - 1]} ${anioVisto}` : anioCompleto ? `Año ${anioVisto}` : desde === hasta ? etiqueta("dia", desde) : `${etiqueta("dia", desde)} al ${etiqueta("dia", hasta)}`;

  /** Lo que muestra la tabla, con todos los niveles abiertos. */
  const exportar = () => {
    const cabecera = [grupos.map((g) => NOMBRES[g]).join(" / "), ...columnas.map((c) => etiqueta(columna, c)), "Total general"];
    const salida: FilaExcel[] = [
      { celdas: [`TABLA DINÁMICA · ${menor ? "FLUJO MENOR" : total ? "FLUJO MAYOR Y MENOR" : "FLUJO MAYOR"}`], negrita: true },
      { celdas: [[textoPeriodo, negocios.length ? (negocios.find((n) => n.id === empresa)?.nombre ?? "Todas las empresas") : "", menor ? "" : variasCuentas ? `Todas las cuentas en ${moneda}` : (cuentas.find((c) => c.id === Number(cuenta))?.nombre ?? "")].filter(Boolean).join(" · ")] },
      { celdas: [] }, { celdas: cabecera, negrita: true },
    ];
    const poner = (n: Nodo) => {
      for (const h of ordenar(n)) {
        salida.push({ celdas: [etiqueta(grupos[h.nivel], h.texto), ...columnas.map((c) => h.valores.get(c) ?? 0), h.total], nivel: h.nivel, negrita: h.nivel === 0 && h.hijos.size > 0 });
        poner(h);
      }
    };
    poner(raiz);
    salida.push({ celdas: ["Total general", ...columnas.map((c) => raiz.valores.get(c) ?? 0), raiz.total], negrita: true });
    descargar(libroExcel("Tabla dinámica", salida), `tabla-dinamica-${mesCompleto ? desde.slice(0, 7) : anioCompleto ? anioVisto : desde}.xlsx`);
  };

  const inicio = cuentas.filter((c) => deCuentas.has(c.id)).reduce((s, c) => s + c.inicio, 0);
  const aparte = total && variasCuentas;
  const suma = (si: (f: FilaCubo) => boolean) => filas.reduce((s, f) => s + (deCuentas.has(f.cuenta) && (empresa === null || f.negocio === empresa) && si(f) ? f.importe : 0), 0);
  const propio = (f: FilaCubo) => aparte && !!f.traslado;
  const entra = suma((f) => f.importe > 0 && !propio(f));
  const sale = suma((f) => f.importe < 0 && !propio(f));
  const traslados = suma(propio);
  // El dinero de las cuentas es de las tres empresas: con una elegida solo hay lo que entró y salió
  const cierre: [string, number][] = empresa !== null ? [["Ingresos", entra], ["Egresos", sale], ["Ingresos menos egresos", entra + sale]] : [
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
                    valores={() => [...new Set(registros.map((r) => r[k]))].sort((a, b) => a.localeCompare(b, "es"))}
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
      <dl className={cx("grid overflow-hidden rounded-xl border border-borde bg-superficie shadow-tarjeta sm:grid-cols-2", { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" }[cierre.length])}>
        {cierre.map(([t, v], i) => (
          <div key={t} title={t === "Traslados por cuadrar" ? "Dinero que salió de una cuenta propia y aún no figura como recibido en otra, o al revés. Si todo está confirmado es cero." : undefined} className={cx("border-b border-r border-borde px-5 py-3", i === cierre.length - 1 && "bg-neta text-white")}>
            <dt className={cx("text-xs font-semibold", i === cierre.length - 1 ? "text-neta-tenue" : "text-tinta-2")}>{t}</dt>
            <dd className={cx("cifra mt-0.5 text-xl font-bold", v < -0.005 && (i === cierre.length - 1 ? "text-neta-peligro" : "text-peligro"))}>{moneda} {cifra(v) || "0.00"}</dd>
          </div>
        ))}
      </dl>
      {empresa === null && dinero}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_268px]">
        {/* La tabla */}
        <section className={cx("min-w-0 overflow-hidden rounded-xl border border-borde bg-white shadow-tarjeta transition-opacity", cargando && "opacity-60")} aria-busy={cargando}>
          <div className="flex flex-wrap items-center gap-2 border-b border-borde px-3 py-2">
            <p className="mr-auto px-1 text-sm font-semibold">
              {valor === "importe" ? "Suma de importe" : "Cantidad de registros"}
              <span className="ml-2 font-normal text-tinta-3">
                {negocios.find((n) => n.id === empresa)?.nombre.concat(" · ")}{textoPeriodo}
              </span>
            </p>
            <button type="button" onClick={() => setCerrados(new Set())} className={cx(botonBarra, "text-tinta-2 hover:bg-fondo")}><UnfoldVertical className="size-4" aria-hidden />Expandir</button>
            <button type="button" onClick={() => setCerrados(new Set(conHijos(raiz)))} className={cx(botonBarra, "text-tinta-2 hover:bg-fondo")}><FoldVertical className="size-4" aria-hidden />Contraer</button>
            <button type="button" onClick={exportar} disabled={!plano.length} className={cx(botonBarra, "border border-borde-fuerte text-tinta hover:bg-fondo disabled:opacity-50")}><FileSpreadsheet className="size-4 text-exito" aria-hidden />Exportar a Excel</button>
          </div>
          <div className={cx("desplazable max-h-[calc(100dvh-13rem)] overflow-auto", !total && "min-h-[300px]")}>
            <table className={cx("w-full border-separate border-spacing-0 text-sm", !total && "uppercase [&_button]:uppercase")}>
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
                {!plano.length && <tr><td colSpan={columnas.length + 2} className="px-4 py-10 text-tinta-3">No hay registros con estos filtros en el periodo elegido.</td></tr>}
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
            <p className={rotulo}>Periodo</p>
            <div className="grid grid-cols-[minmax(0,1fr)_92px] gap-2">
              <Desplegable
                aria-label="Mes"
                valor={mesCompleto ? desde.slice(5, 7) : anioCompleto ? "anio" : ""}
                marcador={desde === hoy && hasta === hoy ? "Hoy" : "Elegir un mes"}
                alCambiar={(m) => irAMes(anioVisto, m)}
                opciones={[{ valor: "anio", texto: "Todo el año" }, ...MESES.map((m, i) => ({ valor: String(i + 1).padStart(2, "0"), texto: m })).filter((o) => `${anioVisto}-${o.valor}` <= hoy.slice(0, 7))]}
                className={elegir}
              />
              <Desplegable
                aria-label="Año"
                valor={String(anioVisto)}
                alCambiar={(a) => irAMes(Number(a), mesCompleto ? desde.slice(5, 7) : "anio")}
                opciones={Array.from({ length: Number(hoy.slice(0, 4)) - desdeAnio + 1 }, (_, i) => String(Number(hoy.slice(0, 4)) - i)).map((a) => ({ valor: a, texto: a }))}
                className={elegir}
              />
            </div>
          </div>

          {negocios.length > 0 && (
            <div>
              <p className={rotulo}>Empresa</p>
              <div className="grid grid-cols-2 gap-1.5">
                {[{ id: null, nombre: "TODAS" }, ...negocios].map((n) => (
                  <button key={n.id ?? "todas"} type="button" aria-pressed={empresa === n.id} onClick={() => elegirEmpresa(n.id)} className={cx("h-9 rounded-lg border text-xs font-semibold", empresa === n.id ? "border-primario bg-primario text-white" : "border-borde-fuerte text-tinta-2 hover:bg-superficie-2")}>
                    {n.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}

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

          {filtrar}
          {porMes && <p className="text-xs text-tinta-3">El año se suma por mes, sin {menor ? "responsable" : "detalle 2"}.</p>}
          <div className="-mx-4 -mb-4"><SeccionPlegable dentro titulo="Cambiar filas y columnas"><div className="space-y-4 p-4">{armar}</div></SeccionPlegable></div>
        </section>
      </div>
    </div>
  );
}
