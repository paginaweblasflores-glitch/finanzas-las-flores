"use client";

import { PuntoMarca } from "@/components/punto-marca";
import { useMemo, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown, FileSpreadsheet, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { Desplegable } from "@/components/desplegable";
import { HojasMes } from "@/components/hojas-mes";
import { EncabezadoPagina } from "@/components/ui";
import type { FilaCubo } from "@/lib/cache";
import { SIN_DETALLE } from "@/lib/hojas";
import { marcarCorrido } from "@/lib/use-corrido";
import { cx, MESES, MESES_CORTOS, monto, porcentaje } from "@/lib/utils";
import { descargar, libroExcel, type CeldaExcel } from "@/lib/xlsx";

type Dimension = "tipo" | "flujo" | "concepto" | "detalle1" | "detalle2" | "empresa" | "cuenta" | "mes" | "dia";

const TIPOS = ["Ingresos", "Egresos", "Entre cuentas propias"];
const tipoDe = (f: FilaCubo) => (f.traslado ? TIPOS[2] : f.importe < 0 ? TIPOS[1] : TIPOS[0]);
const EN_BLANCO = "(en blanco)";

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
  /** Empresas para elegir; vacío en la caja menor. */
  negocios: { id: number; codigo: string; nombre: string }[];
  empresaInicial: number | null;
  cajaId: number;
  cuentas: { id: number; nombre: string; moneda: "PEN" | "USD"; flujo: "mayor" | "menor"; inicio: number }[];
  empresas: Record<number, string>;
}

interface Nodo {
  clave: string;
  texto: string;
  /** 0 es ingreso o egreso; desde 1, los campos elegidos. */
  nivel: number;
  total: number;
  valores: Map<string, number>;
  hijos: Map<string, Nodo>;
}

const nuevoNodo = (clave: string, texto: string, nivel: number): Nodo => ({ clave, texto, nivel, total: 0, valores: new Map(), hijos: new Map() });
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : v < 0 ? `-${monto(-v)}` : monto(v));
const ultimoDia = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}-${new Date(Date.UTC(a, m, 0)).getUTCDate()}`;
const porTexto = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true });
/** Si lo único que hay debajo está en blanco, no hay nada que abrir. */
const seAbre = (n: Nodo) => n.hijos.size > 1 || (n.hijos.size === 1 && !n.hijos.has(EN_BLANCO));

function etiqueta(d: Dimension | "", t: string): string {
  if (d === "mes") return `${MESES_CORTOS[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;
  if (d === "dia") return `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}`;
  return t;
}

const borde = "border-b border-r border-[#b5b5b5]";
const control = "h-8 rounded border border-[#b5b5b5] bg-white px-2 text-[12.5px] font-semibold text-tinta";
const arriba = "h-9 rounded-lg border border-borde-fuerte bg-superficie px-2.5 text-sm font-semibold text-tinta";
const boton = cx(control, "flex items-center gap-1.5 px-2.5 hover:bg-fondo disabled:opacity-45");

/**
 * Tabla dinámica como hoja de caja: saldo anterior, ingresos, egresos y saldo final.
 * Abre contraída, solo con los conceptos; el detalle sale con «+» y los meses van al pie.
 */
export function TablaDinamica({ flujo, filas, porMes, desde, hasta, hoy, desdeAnio, negocios, empresaInicial, cajaId, cuentas, empresas }: Props) {
  const menor = flujo === "menor";
  const total = flujo === "total";
  const unMes = desde.slice(0, 7) === hasta.slice(0, 7);

  const NOMBRES: Record<Dimension, string> = {
    tipo: "Ingreso o egreso", flujo: "Flujo",
    concepto: "Concepto", detalle1: menor ? "Detalle" : "Detalle 1", detalle2: menor ? "Responsable" : "Detalle 2",
    empresa: "Empresa", cuenta: "Cuenta", mes: "Mes", dia: "Día",
  };
  const disponibles: Dimension[] = ["concepto", "detalle1"];
  if (!porMes) disponibles.push("detalle2");
  if (!menor) disponibles.push("empresa", "cuenta");
  if (total) disponibles.push("flujo");
  disponibles.push("mes");
  if (total && !porMes) disponibles.push("dia");

  // Todo esto se conserva al pasar de un mes a otro
  const [campos, setCampos] = useState<Dimension[]>(["concepto", "detalle1"]);
  const [empresa, setEmpresa] = useState<number | null>(empresaInicial);
  const [columnaElegida, setColumna] = useState<Dimension | "" | null>(null);
  const [valor, setValor] = useState<"importe" | "cantidad">("importe");
  const [orden, setOrden] = useState<"monto" | "az">("monto");
  // La cuenta de la hoja al empezar; «PEN» y «USD» suman todas las cuentas de esa moneda
  const [cuenta, setCuenta] = useState<string>(total ? "PEN" : String(cajaId));
  const [concepto, setConcepto] = useState("");
  const [detalle, setDetalle] = useState("");
  const [deFlujo, setDeFlujo] = useState("");
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [conTraslados, setConTraslados] = useState(false);
  const [verCampos, setVerCampos] = useState(false);

  const grupos = useMemo<Dimension[]>(() => ["tipo", ...campos.filter((c) => c !== "detalle2" || !porMes).filter((c) => c !== "dia" || !porMes)], [campos, porMes]);
  // Sin elegir: en un mes, las empresas; en el año, los meses
  const pedida = columnaElegida === null ? (!unMes ? "mes" : menor ? "" : "empresa") : columnaElegida;
  // Con una sola empresa elegida, la columna «Empresa» repetiría el total
  const columna = (empresa !== null && pedida === "empresa") || grupos.includes(pedida as Dimension) || (pedida === "dia" && porMes) ? "" : pedida;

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
      tipo: total && variasCuentas ? tipoDe(f) : tipoDe({ ...f, traslado: false }),
      flujo: datos.get(f.cuenta)?.flujo === "menor" ? "Flujo menor" : "Flujo mayor",
      concepto: f.concepto, detalle1: f.detalle1 === SIN_DETALLE ? EN_BLANCO : f.detalle1, detalle2: f.detalle2?.toUpperCase() || EN_BLANCO,
      empresa: empresas[f.negocio] ?? "", cuenta: datos.get(f.cuenta)?.nombre ?? "", mes: f.dia.slice(0, 7), dia: f.dia, importe: f.importe, cantidad: f.cantidad,
    }));
  }, [filas, cuentas, deCuentas, empresas, empresa, sinTraslados, total, variasCuentas]);

  const { raiz, columnas } = useMemo(() => {
    const r = nuevoNodo("", "", -1);
    const cols = new Set<string>();
    for (const f of registros) {
      if ((concepto && f.concepto !== concepto) || (detalle && f.detalle1 !== detalle) || (deFlujo && f.flujo !== deFlujo)) continue;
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
    return { raiz: r, columnas: [...cols].sort(porTexto) };
  }, [registros, concepto, detalle, deFlujo, valor, columna, grupos]);

  const hijosDe = (n: Nodo) => [...n.hijos.values()].sort((a, b) =>
    a.nivel === 0 ? TIPOS.indexOf(a.texto) - TIPOS.indexOf(b.texto) : orden === "monto" && grupos[a.nivel] !== "mes" && grupos[a.nivel] !== "dia" ? Math.abs(b.total) - Math.abs(a.total) : porTexto(a.texto, b.texto));
  const bajar = (n: Nodo, todo: boolean): Nodo[] => hijosDe(n).flatMap((h) => [h, ...(h.nivel === 0 || (seAbre(h) && (todo || abiertos.has(h.clave))) ? bajar(h, todo) : [])]);
  const plano = bajar(raiz, false);
  const abribles = bajar(raiz, true).filter((n) => n.nivel > 0 && seAbre(n)).map((n) => n.clave);
  const todoAbierto = abribles.length > 0 && abribles.every((c) => abiertos.has(c));
  const alternar = (clave: string) =>
    setAbiertos((s) => {
      const x = new Set(s);
      if (!x.delete(clave)) x.add(clave);
      return x;
    });

  // Filtros: al elegir un concepto se abre su detalle
  const elegirConcepto = (c: string) => {
    setConcepto(c);
    setDetalle("");
    setAbiertos(new Set(c ? TIPOS.map((t) => `/${t}/${c}`) : []));
  };
  const opciones = (textos: string[], elegido: string, todos: string) => [
    { valor: "", texto: todos },
    ...[...new Set(elegido ? [...textos, elegido] : textos)].sort(porTexto).map((t) => ({ valor: t, texto: t.toUpperCase() })),
  ];
  const filtrado = !!(concepto || detalle || deFlujo);

  // Saldos: son de la cuenta completa, así que no van con un filtro ni con una sola empresa
  const conSaldos = !total && empresa === null && !filtrado && valor === "importe";
  const inicio = cuentas.filter((c) => deCuentas.has(c.id)).reduce((s, c) => s + c.inicio, 0);
  // Por mes, cada columna empieza con lo que dejó la anterior
  const inicioDe = (k: number) => inicio + columnas.slice(0, k).reduce((s, c) => s + (raiz.valores.get(c) ?? 0), 0);
  const pesos = !columna;

  const texto = (v: number) => (valor === "cantidad" ? (v ? String(v) : "—") : cifra(v));
  const celdaExcel = (v: number): CeldaExcel => (valor === "cantidad" ? (v ? { entero: v } : "") : Math.abs(v) < 0.005 ? "" : Math.round(v * 100) / 100);
  const peso = (n: Nodo) => {
    const base = raiz.hijos.get(n.clave.split("/")[1])?.total;
    return base ? porcentaje(n.total / base) : "";
  };

  // Periodo ------------------------------------------------------------
  const direccion = (d: string, h: string, e: number | null) => {
    const codigo = negocios.find((n) => n.id === e)?.codigo ?? (total ? "todas" : null);
    return `/resumen?desde=${d}&hasta=${h}${codigo ? `&empresa=${codigo}` : ""}`;
  };
  const elegirEmpresa = (e: number | null) => {
    setEmpresa(e);
    window.history.replaceState(null, "", direccion(desde, hasta, e));
  };
  const anioVisto = Number(desde.slice(0, 4));
  const mesVisto = Number(desde.slice(5, 7));
  const mesCompleto = unMes && desde.endsWith("-01") && hasta === ultimoDia(anioVisto, mesVisto);
  const anioCompleto = desde === `${anioVisto}-01-01` && hasta === `${anioVisto}-12-31`;
  const rutaMes = (a: number, m: number) => direccion(`${a}-${String(m).padStart(2, "0")}-01`, ultimoDia(a, m), empresa);
  const rutaTodo = (a: number) => direccion(`${a}-01-01`, `${a}-12-31`, empresa);
  const [anioHoy, mesHoy] = [Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7))];
  const mesesDe = (a: number) => (a < anioHoy ? 12 : mesHoy);
  const rutaAnio = (a: number) => (mesCompleto && mesVisto <= mesesDe(a) ? rutaMes(a, mesVisto) : rutaTodo(a));
  const periodo = mesCompleto ? `${MESES[mesVisto - 1]} ${anioVisto}` : anioCompleto ? `Año ${anioVisto}` : desde === hasta ? etiqueta("dia", desde) : `${etiqueta("dia", desde)} al ${etiqueta("dia", hasta)}`;
  const nombreEmpresa = negocios.find((n) => n.id === empresa)?.nombre;
  const titulo = [valor === "cantidad" ? "Cantidad de registros" : total || empresa !== null || filtrado ? "Ingresos y egresos" : "Movimiento de caja", nombreEmpresa, periodo].filter(Boolean).join(", ");

  // Pie: el saldo final o, sin saldos, la diferencia
  const pie = conSaldos ? "Saldo final" : raiz.hijos.size > 1 ? (valor === "cantidad" ? "Total de registros" : "Ingresos menos egresos") : "";
  const base = conSaldos ? inicio : 0;
  const pieColumna = (c: string, k: number) => (raiz.valores.get(c) ?? 0) + (conSaldos && columna === "mes" ? inicioDe(k) : 0);
  // Con saldos, una empresa o cuenta sola no tiene saldo final propio: su columna muestra lo que se movió
  const verPieColumna = !conSaldos || columna === "mes";

  const excel = () => {
    const ancho = 1 + columnas.length + 1 + (pesos ? 1 : 0);
    const titulos = Array<string>(ancho).fill("");
    titulos[0] = `TABLA DINÁMICA · ${titulo.toUpperCase()}${moneda === "US$" ? " · DÓLARES" : ""}`;
    const encabezado = (t: string, w: number) => ({ titulo: t, ancho: w, fondo: "0D3B42", letraBlanca: true });
    descargar(libroExcel({
      hoja: periodo.toUpperCase().replace(/[\\/]/g, "-"),
      titulos,
      columnas: [encabezado(grupos.slice(1).map((g) => NOMBRES[g].toUpperCase()).join(" / "), 46), ...columnas.map((c) => encabezado(etiqueta(columna, c).toUpperCase(), 16)), encabezado("TOTAL", 18), ...(pesos ? [encabezado("% DEL TOTAL", 14)] : [])],
      filas: [
        ...(conSaldos ? [{ celdas: ["SALDO ANTERIOR", ...columnas.map((_, k) => (columna === "mes" ? celdaExcel(inicioDe(k)) : "")), celdaExcel(inicio), ...(pesos ? [""] : [])] as CeldaExcel[], negrita: true }] : []),
        ...plano.map((n) => ({
          celdas: [`${"    ".repeat(n.nivel)}${etiqueta(grupos[n.nivel], n.texto).toUpperCase()}`, ...columnas.map((c) => celdaExcel(n.valores.get(c) ?? 0)), celdaExcel(n.total), ...(pesos ? [n.nivel ? peso(n) : ""] : [])] as CeldaExcel[],
          negrita: n.nivel === 0,
        })),
        ...(pie ? [{ celdas: [pie.toUpperCase(), ...columnas.map((c, k) => (verPieColumna ? celdaExcel(pieColumna(c, k)) : "")), celdaExcel(raiz.total + base), ...(pesos ? [""] : [])] as CeldaExcel[], negrita: true }] : []),
      ],
      fijas: 1,
    }), `tabla-dinamica-${[nombreEmpresa, periodo].filter(Boolean).join("-").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}.xlsx`);
  };

  const campoFila = (i: number) => (
    <Desplegable
      key={i}
      aria-label={`Fila ${i + 1}`}
      valor={campos[i] ?? ""}
      alCambiar={(v) => {
        setAbiertos(new Set());
        setCampos((g) => {
          const n = [...g];
          if (v) n[i] = v as Dimension;
          else n.splice(i);
          return [...new Set(n)];
        });
      }}
      opciones={[
        ...(i > 0 ? [{ valor: "", texto: "(ninguna)" }] : []),
        ...disponibles.filter((d) => !campos.slice(0, i).includes(d)).map((d) => ({ valor: d, texto: NOMBRES[d] })),
      ]}
      className={cx(control, "w-[140px]")}
    />
  );
  const rotulo = "mb-1 block text-xs font-semibold text-tinta-2";
  const num = cx(borde, "cifra whitespace-nowrap px-3 text-right");

  return (
    <>
    <EncabezadoPagina titulo="Tabla dinámica" acciones={<>
        {negocios.length > 0 && (
          <Desplegable aria-label="Empresa" valor={empresa === null ? "" : String(empresa)} alCambiar={(v) => elegirEmpresa(v ? Number(v) : null)}
            opciones={[{ valor: "", texto: "Todas las empresas" }, ...negocios.map((n) => ({ valor: String(n.id), texto: n.nombre }))]} className={cx(arriba, "w-[186px]")} />
        )}
        {!menor && (
          <Desplegable aria-label="Cuenta" valor={cuenta} alCambiar={setCuenta} className={cx(arriba, "w-[190px]")}
            opciones={(() => {
              const todas = [{ valor: "PEN", texto: "Cuentas en soles" }, { valor: "USD", texto: "Cuentas en dólares" }];
              const una = cuentas.map((c) => ({ valor: String(c.id), texto: c.nombre }));
              return total ? [...todas, ...una] : [...una, ...todas];
            })()} />
        )}
        {total && <Desplegable aria-label="Flujo" valor={deFlujo} alCambiar={setDeFlujo} opciones={[{ valor: "", texto: "Los dos flujos" }, { valor: "Flujo mayor", texto: "Flujo mayor" }, { valor: "Flujo menor", texto: "Flujo menor" }]} className={cx(arriba, "w-[140px]")} />}
      <button type="button" disabled={!plano.length} onClick={excel} className="flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-45">
        <FileSpreadsheet className="size-4 text-exito" aria-hidden /> Descargar Excel
      </button>
    </>} />
    <section aria-label={titulo} className="overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#b5b5b5] px-3 py-2">
        <h2 className="mr-auto text-sm font-bold uppercase text-tinta">{titulo}</h2>
        <Desplegable aria-label="Concepto" valor={concepto} alCambiar={elegirConcepto} opciones={opciones(registros.map((r) => r.concepto), concepto, "Todos los conceptos")} className={cx(control, "w-[210px]")} />
        <Desplegable aria-label="Detalle" valor={detalle} alCambiar={setDetalle} opciones={opciones(registros.filter((r) => !concepto || r.concepto === concepto).map((r) => r.detalle1), detalle, "Todos los detalles")} className={cx(control, "w-[190px]")} />
        <button type="button" disabled={!abribles.length} onClick={() => setAbiertos(new Set(todoAbierto ? [] : abribles))} className={boton}>
          {todoAbierto ? <ChevronsDownUp className="size-4" aria-hidden /> : <ChevronsUpDown className="size-4" aria-hidden />}{todoAbierto ? "Cerrar detalle" : "Abrir detalle"}
        </button>
        <button type="button" aria-expanded={verCampos} onClick={() => setVerCampos((v) => !v)} className={cx(boton, verCampos && "bg-[#e4f0f1]")}><SlidersHorizontal className="size-4" aria-hidden />Campos</button>
      </div>

      {verCampos && (
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3 border-b border-[#b5b5b5] bg-[#f5f9fa] px-3 py-2.5">
          <div><p className={rotulo}>Filas</p><div className="flex flex-wrap gap-1.5">{[0, 1, 2].slice(0, campos.length + 1).map(campoFila)}</div></div>
          <div>
            <p className={rotulo}>Columnas</p>
            <Desplegable aria-label="Columnas" valor={columna} alCambiar={(v) => setColumna(v as Dimension | "")} className={cx(control, "w-[140px]")}
              opciones={[{ valor: "", texto: "(ninguna)" }, ...disponibles.filter((d) => !campos.includes(d) && d !== "detalle2" && d !== "concepto").map((d) => ({ valor: d, texto: NOMBRES[d] }))]} />
          </div>
          <div>
            <p className={rotulo}>Valores</p>
            <Desplegable aria-label="Valores" valor={valor} alCambiar={(v) => setValor(v as "importe" | "cantidad")} opciones={[{ valor: "importe", texto: "Suma" }, { valor: "cantidad", texto: "Cantidad" }]} className={cx(control, "w-[120px]")} />
          </div>
          <div>
            <p className={rotulo}>Orden</p>
            <Desplegable aria-label="Orden" valor={orden} alCambiar={(v) => setOrden(v as "az" | "monto")} opciones={[{ valor: "monto", texto: "Mayor monto" }, { valor: "az", texto: "A a Z" }]} className={cx(control, "w-[140px]")} />
          </div>
          {total && variasCuentas && (
            <label className="flex h-8 cursor-pointer items-center gap-2 text-sm text-tinta-2">
              <input type="checkbox" checked={conTraslados} onChange={(e) => setConTraslados(e.target.checked)} className="size-4 accent-[var(--color-primario)]" />
              Incluir traslados entre cuentas propias
            </label>
          )}
        </div>
      )}

      <div ref={marcarCorrido} className="desplazable max-h-[max(340px,calc(100dvh-14rem))] overflow-auto bg-[#f3f3f3]">
        <table aria-label={titulo} className={cx("w-full border-separate border-spacing-0 bg-white text-[13px]", "uppercase [&_button]:uppercase", pesos && "max-w-[900px]")}>
          <thead>
            <tr>
              <th scope="col" className={cx(borde, "sticky left-0 top-0 z-30 h-9 bg-[#0d3b42] px-3 text-left font-bold uppercase text-white", columnas.length > 0 && "min-w-[170px] sm:min-w-[250px]")}>{NOMBRES[grupos[1]] ?? "Concepto"}</th>
              {[...columnas.map((c) => etiqueta(columna, c)), pesos ? `${valor === "cantidad" ? "Cantidad" : `Importe ${moneda}`}` : `Total ${valor === "cantidad" ? "" : moneda}`, ...(pesos ? ["% del total"] : [])].map((t) => (
                <th key={t} scope="col" className={cx(borde, "sticky top-0 z-20 h-9 whitespace-nowrap bg-[#0d3b42] px-3 text-right font-bold uppercase text-white", pesos && "w-[110px] sm:w-[170px]")}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {conSaldos && (
              <tr className="font-semibold text-tinta">
                <th scope="row" className={cx(borde, "sticky left-0 z-10 h-9 bg-white px-3 text-left font-semibold")}>Saldo anterior</th>
                {columnas.map((c, k) => <td key={c} className={num}>{columna === "mes" ? cifra(inicioDe(k)) : ""}</td>)}
                <td className={num}>{cifra(inicio)}</td>
                {pesos && <td className={borde} />}
              </tr>
            )}
            {plano.map((n) => {
              const nombre = etiqueta(grupos[n.nivel], n.texto);
              const abre = n.nivel > 0 && seAbre(n);
              const abierto = abre && abiertos.has(n.clave);
              const seccion = n.nivel === 0;
              const fondo = seccion ? "bg-[#d6e7ea]" : n.nivel === 1 ? "bg-white" : "bg-[#fafafa]";
              const letra = seccion ? "font-bold text-tinta" : n.nivel === 1 ? "font-semibold text-tinta" : "font-normal text-tinta-2";
              const numero = cx(num, fondo, seccion && n.texto === TIPOS[1] && valor === "importe" && "text-peligro");
              return (
                <tr key={n.clave} className={letra}>
                  <th scope="row" className={cx(borde, "sticky left-0 z-10 p-0 text-left", fondo, letra)}>
                    {abre ? (
                      <button type="button" aria-expanded={abierto} onClick={() => alternar(n.clave)} style={{ paddingLeft: 8 + (n.nivel - 1) * 24 }}
                        className="flex min-h-9 w-full items-center gap-2 py-1 pr-3 text-left hover:bg-[#eef6f7]">
                        <span className="grid size-[18px] shrink-0 place-items-center rounded-sm border border-[#8a8a8a] bg-white text-tinta" aria-hidden>{abierto ? <Minus className="size-3" /> : <Plus className="size-3" />}</span>
                        <span><PuntoMarca nombre={nombre} />{nombre}</span>
                      </button>
                    ) : (
                      <span className={cx("flex items-center py-1 pr-3", n.nivel < 2 ? "min-h-9" : "min-h-[30px]")} style={{ paddingLeft: seccion ? 12 : 34 + (n.nivel - 1) * 24 - (n.nivel > 1 ? 10 : 0) }}><PuntoMarca nombre={nombre} />{nombre}</span>
                    )}
                  </th>
                  {columnas.map((c) => <td key={c} className={numero}>{texto(n.valores.get(c) ?? 0)}</td>)}
                  <td className={cx(numero, !pesos && n.nivel === 1 && "font-bold")}>{texto(n.total)}</td>
                  {pesos && <td className={cx(num, fondo, "font-normal text-tinta-2")}>{seccion ? "" : peso(n)}</td>}
                </tr>
              );
            })}
            {!plano.length && <tr><td colSpan={columnas.length + 3} className="px-4 py-10 normal-case text-tinta-3">No hay registros con estos filtros en {periodo}.</td></tr>}
          </tbody>
          {pie && (plano.length > 0 || conSaldos) && (
            <tfoot>
              <tr className="font-bold text-white [&>*]:sticky [&>*]:bottom-0 [&>*]:bg-[#0d3b42]">
                <th scope="row" className={cx(borde, "left-0 z-30 h-9 px-3 text-left")}>{pie}</th>
                {columnas.map((c, k) => <td key={c} className={cx(num, "z-20")}>{verPieColumna ? texto(pieColumna(c, k)) : ""}</td>)}
                <td className={cx(num, "z-20")}>{texto(raiz.total + base)}</td>
                {pesos && <td className={cx(borde, "z-20")} />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <HojasMes
        mes={mesCompleto ? mesVisto : anioCompleto ? null : 0}
        anio={anioVisto}
        anios={Array.from({ length: anioHoy - desdeAnio + 1 }, (_, i) => anioHoy - i).map((a) => ({ valor: rutaAnio(a), texto: String(a) }))}
        rutaAnio={rutaAnio(anioVisto)}
        todo={rutaTodo(anioVisto)}
        meses={Array.from({ length: mesesDe(anioVisto) }, (_, i) => rutaMes(anioVisto, i + 1))}
      />
    </section>
    </>
  );
}
