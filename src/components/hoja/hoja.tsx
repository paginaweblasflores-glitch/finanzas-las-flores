"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Ban, Check, CircleAlert, Clock, FilterX, KeyRound, LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { guardarFila } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import { Desplegable } from "@/components/desplegable";
import {
  bloquesDeBancos, claveCelda, conceptosDeHoja, empresaDe, filaParaCorregir, interpretarMayor, interpretarMenor, leerMonto, TITULO_COLUMNA,
  type BloqueBanco, type ColumnaBanco, type ContextoHoja, type FilaEscrita, type FilaHoja, type Inicio,
} from "@/lib/hojas";
import { cx, MESES, monto } from "@/lib/utils";
import { CeldaLista } from "./celda-lista";
import { DialogoAnular } from "./dialogo-anular";
import { FiltroColumna } from "./filtro-columna";

const ALTO = 30;

type ClaveTexto = "fecha" | "empresa" | "concepto" | "detalle1" | "detalle2" | "responsable" | "comprobante";
interface Columna {
  clave: string;
  titulo: string;
  ancho: number;
  /** Columna de texto con autofiltro. */
  texto?: ClaveTexto;
  tipo: "texto" | "importe" | "saldo" | "banco" | "saldo-banco" | "general";
  bloque?: BloqueBanco;
  indice?: number;
  columna?: ColumnaBanco;
  /** Fondo del encabezado, tomado del Excel. */
  cabecera?: string;
}

interface Props {
  variante: "mayor" | "menor";
  titulo: string;
  filas: FilaHoja[];
  inicio: Inicio;
  ctx: ContextoHoja;
  hoy: string;
  periodo: string;
  anios: number[];
  /** Ruta base de las pestañas de meses. */
  ruta: string;
  /** Flujo mayor: hoja de soles o de dólares. */
  hoja?: "soles" | "dolares";
  /** Mes cerrado por gerencia: no se registra ni corrige. */
  cerrado: boolean;
  /** Botón adicional en la barra (entregas por confirmar). */
  extra?: ReactNode;
}

const COLOR_MAYOR: Record<ColumnaBanco, string> = {
  culqi: "bg-[#00b050] text-black", real: "bg-[#00b050] text-black", yape: "bg-[#f68d36] text-black", ingreso: "bg-[#2259aa] text-white", egreso: "bg-[#1f3864] text-white",
};
const POR_DEFECTO: Record<string, { detalle1?: string; detalle2?: string }> = {
  Culqi: { detalle1: "Transferencias", detalle2: "Tarjeta" },
  YAPE: { detalle1: "Ingresos", detalle2: "Yape" },
};

const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
const cifra = (v: number) => (v < 0 ? `-${monto(-v)}` : monto(v));

/** Hoja de registro con las mismas columnas, colores, listas y filtros que el Excel. La última fila es la de registro. */
export function Hoja({ variante, titulo, filas, inicio, ctx, hoy, periodo, anios, ruta, hoja = "soles", cerrado, extra }: Props) {
  const router = useRouter();
  const mayor = variante === "mayor";
  const esDolares = hoja === "dolares";
  const moneda = esDolares ? "US$" : "S/";
  const bloques = useMemo(() => (mayor && !esDolares ? bloquesDeBancos(ctx.cuentas) : []), [mayor, esDolares, ctx.cuentas]);
  const conceptos = useMemo(() => conceptosDeHoja(ctx.categorias, variante), [ctx.categorias, variante]);
  const empresas = useMemo(() => ctx.negocios.filter((n) => n.activo), [ctx.negocios]);

  /* ---------------- Empresa (solo flujo mayor): deja sus filas y sus cuentas ---------------- */
  const [empresa, setEmpresa] = useState<number | null>(null);
  const bloquesVista = useMemo(
    () => bloques.map((b, i) => ({ b, i })).filter(({ b }) => !empresa || b.negocioId === empresa),
    [bloques, empresa],
  );

  const columnas = useMemo<Columna[]>(() => {
    if (!mayor) {
      const c = "bg-[#ff6699] text-black";
      return [
        { clave: "fecha", titulo: "FECHA", ancho: 108, texto: "fecha", tipo: "texto", cabecera: c },
        { clave: "concepto", titulo: "CONCEPTO", ancho: 182, texto: "concepto", tipo: "texto", cabecera: c },
        { clave: "detalle1", titulo: "DETALLE", ancho: 138, texto: "detalle1", tipo: "texto", cabecera: c },
        { clave: "detalle2", titulo: "DESCRIPCIÓN", ancho: 180, texto: "detalle2", tipo: "texto", cabecera: c },
        { clave: "responsable", titulo: "RESPONSABLE", ancho: 160, texto: "responsable", tipo: "texto", cabecera: c },
        { clave: "comprobante", titulo: "COMPROBANTE", ancho: 142, texto: "comprobante", tipo: "texto", cabecera: c },
        { clave: "importe", titulo: "IMPORTE", ancho: 104, tipo: "importe", cabecera: c },
        { clave: "saldo", titulo: "SALDO", ancho: 104, tipo: "saldo", cabecera: c },
      ];
    }
    const c = "bg-[#1f3864] text-white";
    return [
      { clave: "fecha", titulo: "Fecha", ancho: 108, texto: "fecha", tipo: "texto", cabecera: c },
      { clave: "empresa", titulo: "Empresa", ancho: 132, texto: "empresa", tipo: "texto", cabecera: c },
      { clave: "concepto", titulo: "Concepto", ancho: 146, texto: "concepto", tipo: "texto", cabecera: c },
      { clave: "detalle1", titulo: "Detalle 1", ancho: 134, texto: "detalle1", tipo: "texto", cabecera: c },
      { clave: "detalle2", titulo: "Detalle 2", ancho: 150, texto: "detalle2", tipo: "texto", cabecera: c },
      { clave: "comprobante", titulo: "Comprobante", ancho: 122, texto: "comprobante", tipo: "texto", cabecera: c },
      { clave: "importe", titulo: "Importe", ancho: 106, tipo: "importe", cabecera: c },
      { clave: "saldo", titulo: "Saldo", ancho: 112, tipo: "saldo", cabecera: c },
      ...bloquesVista.flatMap(({ b, i }): Columna[] => [
        ...b.columnas.map((col): Columna => ({ clave: claveCelda(b.cuentaId, col), titulo: TITULO_COLUMNA[col], ancho: 94, tipo: "banco", bloque: b, columna: col, cabecera: COLOR_MAYOR[col] })),
        { clave: `saldo-${b.cuentaId}`, titulo: b.titulo, ancho: 114, tipo: "saldo-banco", bloque: b, indice: i, cabecera: c },
      ]),
      ...(bloques.length && !empresa ? [{ clave: "general", titulo: "GENERAL", ancho: 118, tipo: "general" as const, cabecera: c }] : []),
    ];
  }, [mayor, bloques.length, bloquesVista, empresa]);

  // Fecha, empresa y concepto quedan fijos al desplazarse hacia los bancos
  const fijas = mayor && !esDolares ? 3 : 0;
  const ANCHO_NUM = 46;
  const anchoTotal = ANCHO_NUM + columnas.reduce((s, c) => s + c.ancho, 0);
  const izquierda = (i: number) => ANCHO_NUM + columnas.slice(0, i).reduce((s, c) => s + c.ancho, 0);
  const estiloFijo = (i: number): CSSProperties | undefined => (i < fijas ? { position: "sticky", left: izquierda(i), zIndex: 2 } : undefined);

  /* ---------------- Autofiltro ---------------- */
  const [filtros, setFiltros] = useState<Partial<Record<ClaveTexto, Set<string>>>>({});
  const numeradas = useMemo(() => filas.map((f, i) => ({ f, n: i + 1 })), [filas]);
  const visibles = useMemo(
    () => numeradas.filter(({ f }) => (!empresa || f.negocioId === empresa) && (Object.entries(filtros) as [ClaveTexto, Set<string>][]).every(([k, s]) => s.has(f[k]))),
    [numeradas, filtros, empresa],
  );
  const valoresDe = useCallback(
    (k: ClaveTexto) => [...new Set(filas.map((f) => f[k]))].sort((a, b) => a.localeCompare(b, "es", { numeric: true })),
    [filas],
  );
  const filtrando = Object.keys(filtros).length > 0 || Boolean(empresa);

  /* ---------------- Solo se dibujan las filas a la vista ---------------- */
  const caja = useRef<HTMLDivElement>(null);
  const [vista, setVista] = useState({ desde: 0, hasta: 60 });
  const recalcular = useCallback(() => {
    const el = caja.current;
    if (!el) return;
    const desde = Math.max(0, Math.floor(el.scrollTop / ALTO) - 12);
    const hasta = Math.ceil((el.scrollTop + el.clientHeight) / ALTO) + 12;
    setVista((v) => (v.desde === desde && v.hasta === hasta ? v : { desde, hasta }));
  }, []);
  // Abre al final, donde está la fila de registro, como cuando se deja el Excel
  useLayoutEffect(() => {
    if (caja.current) caja.current.scrollTop = caja.current.scrollHeight;
    recalcular();
  }, [periodo, recalcular]);
  useEffect(() => {
    recalcular();
    window.addEventListener("resize", recalcular);
    return () => window.removeEventListener("resize", recalcular);
  }, [recalcular, visibles.length]);

  /* ---------------- Fila de registro ---------------- */
  const vacia = useCallback((): FilaEscrita => ({
    fecha: hoy.startsWith(periodo) ? hoy : `${periodo}-01`, negocioId: null, concepto: "", detalle1: "", detalle2: "", responsable: "", comprobante: "", importe: "", bancos: {},
  }), [hoy, periodo]);
  const [fila, setFila] = useState<FilaEscrita>(vacia);
  const [corrigiendo, setCorrigiendo] = useState<FilaHoja | null>(null);
  const [clave, setClave] = useState("");
  const [intento, setIntento] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const [nueva, setNueva] = useState<number | null>(null);
  const [anular, setAnular] = useState<FilaHoja | null>(null);
  const [guardando, iniciar] = useTransition();

  const escrita: FilaEscrita = { ...fila, negocioId: fila.negocioId ?? empresa };
  const interpretacion = mayor ? interpretarMayor(escrita, ctx) : interpretarMenor(escrita, ctx);
  const tocada = Boolean(fila.concepto || fila.detalle2 || fila.comprobante || fila.importe || Object.values(fila.bancos).some(Boolean));
  const conError = (k: string) => intento && !interpretacion.ok && interpretacion.celda === k;

  const concepto = conceptos.find((c) => c.nombre === fila.concepto);
  const poner = (c: Partial<FilaEscrita>) => { setErrorServidor(null); setFila((f) => ({ ...f, ...c })); };

  function cambiarConcepto(nombre: string) {
    const c = conceptos.find((x) => x.nombre === nombre);
    const d = mayor ? POR_DEFECTO[nombre] : undefined;
    poner({
      concepto: nombre,
      detalle1: d?.detalle1 ?? (c?.detalles.length === 1 ? c.detalles[0] : ""),
      detalle2: fila.detalle2 || d?.detalle2 || "",
      importe: conSigno(fila.importe, nombre),
    });
  }

  /** El signo lo pone el concepto cuando solo puede ser entrada o solo salida. */
  function conSigno(texto: string, nombre = fila.concepto): string {
    const v = leerMonto(texto);
    if (!texto.trim() || Number.isNaN(v) || v === 0) return texto;
    const c = conceptos.find((x) => x.nombre === nombre);
    if (!c) return cifraEditable(v);
    if (c.egreso && !c.ingreso) return cifraEditable(-Math.abs(v));
    if (!mayor && c.ingreso) return cifraEditable(Math.abs(v));
    return cifraEditable(v);
  }

  function salirDeBanco(b: BloqueBanco, col: ColumnaBanco) {
    const k = claveCelda(b.cuentaId, col);
    const texto = fila.bancos[k] ?? "";
    let v = leerMonto(texto);
    if (!texto.trim() || Number.isNaN(v) || v === 0) return;
    const bancos = { ...fila.bancos };
    let importe = fila.importe;
    if (col === "culqi" || col === "yape") {
      if (col === "culqi") v = Math.abs(v);
      // CULQI y YAPE salen del efectivo por el mismo monto
      if (v > 0 && b.moneda === "PEN" && fila.concepto !== "Ventas") importe = cifraEditable(-v);
    } else if (col === "egreso" && v > 0) {
      // Un egreso es negativo, salvo que otro banco ya esté entregando ese dinero
      const otroSale = Object.entries(bancos).some(([x, t]) => x !== k && leerMonto(t) < 0);
      if (!otroSale) v = -v;
    } else if (col === "real") v = Math.abs(v);
    bancos[k] = cifraEditable(v);
    poner({ bancos, importe });
  }

  function cancelar() {
    setCorrigiendo(null);
    setClave("");
    setIntento(false);
    setErrorServidor(null);
    setFila(vacia());
  }

  function corregir(f: FilaHoja) {
    setCorrigiendo(f);
    setFila(filaParaCorregir(f));
    setIntento(false);
    setErrorServidor(null);
    setClave("");
    requestAnimationFrame(() => enfocar("concepto"));
  }

  function guardar() {
    if (guardando) return;
    setIntento(true);
    if (!interpretacion.ok) {
      enfocar(interpretacion.celda);
      return;
    }
    if (corrigiendo && !clave) {
      enfocar("clave");
      return;
    }
    iniciar(async () => {
      const r = await guardarFila({ id: corrigiendo?.id ?? null, variante, hoja, fila: escrita, clave: corrigiendo ? clave : null });
      if (!r.ok) {
        setErrorServidor(r.error);
        if (corrigiendo) { setClave(""); enfocar("clave"); }
        return;
      }
      avisar(r.mensaje ?? "Guardado.");
      setNueva(r.id ?? null);
      setIntento(false);
      setErrorServidor(null);
      setClave("");
      setCorrigiendo(null);
      // La siguiente fila empieza con la misma fecha y empresa
      setFila({ ...vacia(), ...(corrigiendo ? {} : { fecha: fila.fecha, negocioId: fila.negocioId }) });
      requestAnimationFrame(() => enfocar("concepto"));
      const mes = escrita.fecha.slice(0, 7);
      if (mes !== periodo) avisar(`La fila quedó en ${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}.`);
    });
  }

  // La fila recién guardada se muestra resaltada (al llegar los datos nuevos)
  const indiceNueva = nueva === null ? -1 : visibles.findIndex(({ f }) => f.id === nueva);
  useEffect(() => {
    if (indiceNueva < 0 || !caja.current) return;
    const el = caja.current;
    const y = indiceNueva * ALTO;
    if (y < el.scrollTop || y > el.scrollTop + el.clientHeight - ALTO * 6) el.scrollTop = Math.max(0, y - el.clientHeight + ALTO * 8);
    const t = setTimeout(() => setNueva(null), 4000);
    return () => clearTimeout(t);
  }, [indiceNueva]);

  const teclaGuardar = (e: KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLElement).blur(); requestAnimationFrame(() => document.getElementById("guardar-fila")?.click()); }
    if (e.key === "Escape" && corrigiendo) cancelar();
  };

  /* ---------------- Sugerencias de lo ya escrito en el mes ---------------- */
  const sugerencias = useMemo(() => {
    const de = (k: "detalle2" | "responsable") => {
      const n = new Map<string, number>();
      for (const f of filas) if (f[k]) n.set(f[k], (n.get(f[k]) ?? 0) + 1);
      return [...n].sort((a, b) => b[1] - a[1]).slice(0, 300).map(([v]) => v);
    };
    return { detalle2: de("detalle2"), responsable: de("responsable") };
  }, [filas]);

  /* ---------------- Totales ---------------- */
  const vivas = visibles.filter(({ f }) => !f.anulado && f.estado !== "rechazado");
  const suma = vivas.reduce((s, { f }) => s + f.importe, 0);
  const ultimo = filas[filas.length - 1];
  const saldoActual = ultimo?.saldo ?? inicio.caja;
  const elegida = filas.find((f) => f.id === seleccion) ?? null;
  const editable = Boolean(elegida?.propia && !elegida.anulado && elegida.estado !== "rechazado" && !cerrado);

  const anio = periodo.slice(0, 4);
  const enlace = (p: string, h: string = hoja) => `${ruta}?periodo=${p}${h === "dolares" ? "&hoja=dolares" : ""}`;

  const td = "h-[30px] overflow-hidden text-ellipsis whitespace-nowrap border-b border-r border-[#d4d4d4] px-1.5";
  const campo = (k: string, extra?: string) =>
    cx("h-[34px] w-full bg-transparent px-1.5 text-[12.5px] outline-none placeholder:text-tinta-3 focus:bg-white focus:shadow-[inset_0_0_0_2px_#1a7f43] disabled:cursor-not-allowed disabled:bg-black/5",
      conError(k) && "bg-peligro-suave shadow-[inset_0_0_0_2px_var(--color-peligro)]", extra);

  const desde = Math.min(vista.desde, Math.max(0, visibles.length - 1));
  const dibujadas = visibles.slice(desde, vista.hasta);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Barra de la hoja */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold tracking-tight text-tinta">
          {mayor ? "Flujo mayor" : "Flujo de caja"}
          <span className="ml-2 text-sm font-medium text-tinta-3">{MESES[Number(periodo.slice(5)) - 1]} {anio}</span>
        </h1>
        {mayor && (
          <label className="flex items-center gap-2 text-sm font-medium text-tinta-2">
            Empresa
            <Desplegable
              aria-label="Empresa"
              valor={empresa ? String(empresa) : ""}
              alCambiar={(v) => setEmpresa(Number(v) || null)}
              opciones={[{ valor: "", texto: "Todas las empresas" }, ...empresas.map((n) => ({ valor: String(n.id), texto: empresaDe(ctx.negocios, n.id) }))]}
              className="h-9 w-[190px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm"
            />
          </label>
        )}
        {extra}
        {filtrando && (
          <button type="button" onClick={() => { setFiltros({}); setEmpresa(null); }} className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-tinta-2 hover:bg-superficie">
            <FilterX className="size-4" aria-hidden /> Quitar filtros
          </button>
        )}
        <button type="button" disabled={!editable || guardando} onClick={() => elegida && corregir(elegida)}
          title={editable ? undefined : "Primero haga clic en la fila que quiere corregir"}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-superficie-2 disabled:cursor-not-allowed disabled:opacity-45">
          <Pencil className="size-4" aria-hidden /> Corregir
        </button>
        <button type="button" disabled={!editable || guardando} onClick={() => setAnular(elegida)}
          title={editable ? undefined : "Primero haga clic en la fila que quiere anular"}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-peligro hover:bg-peligro-suave disabled:cursor-not-allowed disabled:opacity-45">
          <Ban className="size-4" aria-hidden /> Anular
        </button>
      </div>

      {/* La hoja */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
        <div ref={caja} onScroll={recalcular} className="desplazable relative min-h-0 flex-1 overflow-auto">
          <table aria-label={titulo} aria-rowcount={filas.length} className="border-separate border-spacing-0 text-[12.5px] text-[#1b1b1b]" style={{ width: mayor && !esDolares ? anchoTotal : "100%", minWidth: anchoTotal, tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: ANCHO_NUM }} />
              {columnas.map((c) => <col key={c.clave} style={{ width: c.ancho }} />)}
            </colgroup>
            <thead className="sticky top-0 z-20">
              <tr>
                <th className="sticky left-0 z-[3] border-b border-r border-[#b5b5b5] bg-[#f0f0f0]" aria-hidden />
                <th colSpan={8} className="h-8 border-b border-r border-[#b5b5b5] bg-white text-center text-[14px] font-bold tracking-wide">{titulo}</th>
                {gruposDeBancos(bloquesVista.map((x) => x.b)).map((g) => (
                  <th key={g.clave} colSpan={g.columnas} className="border-b border-r border-[#b5b5b5] bg-white px-1 text-center text-[12px] font-bold">{g.titulo}</th>
                ))}
                {columnas.some((c) => c.tipo === "general") && <th className="border-b border-r border-[#b5b5b5] bg-white text-center text-[12px] font-bold">TOTAL</th>}
              </tr>
              <tr>
                <th scope="col" className="sticky left-0 z-[3] h-9 border-b border-r border-[#b5b5b5] bg-[#f0f0f0] text-[11px] font-medium text-[#555]">N.º</th>
                {columnas.map((c, i) => (
                  <th key={c.clave} scope="col" style={estiloFijo(i)} className={cx("border-b border-r border-[#b5b5b5] px-1.5 font-bold", c.cabecera)}>
                    <span className={cx("flex items-center gap-1", c.texto ? "justify-between" : "justify-center")}>
                      <span className="truncate">{c.titulo}</span>
                      {c.texto && (
                        <FiltroColumna
                          titulo={c.titulo}
                          valores={valoresDe(c.texto)}
                          marcados={filtros[c.texto] ?? null}
                          formato={c.texto === "fecha" ? fechaCorta : undefined}
                          alCambiar={(s) => setFiltros((f) => { const n = { ...f }; if (s) n[c.texto!] = s; else delete n[c.texto!]; return n; })}
                        />
                      )}
                    </span>
                  </th>
                ))}
              </tr>
              {/* Saldo con el que empieza el mes */}
              <tr className="font-semibold">
                <td className="sticky left-0 z-[3] h-[28px] border-b border-r border-[#b5b5b5] bg-[#f0f0f0]" />
                {columnas.map((c, i) => (
                  <td key={c.clave} style={estiloFijo(i)} className={cx("border-b border-r border-[#b5b5b5] bg-[#fafafa] px-1.5", c.tipo !== "texto" && "cifra text-right")}>
                    {c.clave === "concepto" ? "Saldo anterior"
                      : c.tipo === "saldo" ? cifra(inicio.caja)
                      : c.tipo === "saldo-banco" ? cifra(inicio.bancos[c.indice!])
                      : c.tipo === "general" ? cifra(bloques.reduce((s, b, j) => s + (b.enGeneral ? inicio.bancos[j] : 0), 0))
                      : ""}
                  </td>
                ))}
              </tr>
            </thead>

            <tbody>
              {desde > 0 && <tr aria-hidden><td colSpan={columnas.length + 1} style={{ height: desde * ALTO, padding: 0 }} /></tr>}
              {dibujadas.map(({ f, n }) => {
                const marcada = f.id === seleccion;
                const fuera = f.anulado || f.estado === "rechazado";
                const fondo = f.id === corrigiendo?.id ? "bg-[#fff4d6]" : marcada ? "bg-[#dfeaff]" : f.id === nueva ? "bg-[#e3f6e8]" : "bg-white";
                return (
                  <tr key={f.id} data-fila={f.id} aria-rowindex={n} aria-selected={marcada} onClick={() => setSeleccion(marcada ? null : f.id)} className="cursor-default">
                    <td className="sticky left-0 z-[3] h-[30px] border-b border-r border-[#d4d4d4] bg-[#f0f0f0] p-0 text-center text-[11px] text-[#555]">
                      <button type="button" aria-label={`Elegir fila ${n}`} aria-pressed={marcada} onClick={(e) => { e.stopPropagation(); setSeleccion(marcada ? null : f.id); }} className={cx("size-full", marcada && "bg-primario font-semibold text-white")}>{n}</button>
                    </td>
                    {columnas.map((c, i) => (
                      <td key={c.clave} style={estiloFijo(i)} className={cx(td, fondo, fuera && "text-tinta-3 line-through", claseCelda(c, f, mayor, fuera))}
                        title={c.texto ? (f[c.texto] || undefined) : c.clave === "importe" && f.motivo ? f.motivo : undefined}>
                        {contenidoCelda(c, f)}
                        {c.clave === "concepto" && f.estado === "pendiente" && !f.anulado && <span title="Por confirmar: todavía no suma al saldo" className="ml-1 inline-block align-[-2px]"><Clock className="size-3.5" aria-label="Por confirmar" /></span>}
                        {c.clave === "detalle2" && f.anulado && <span className="ml-1 inline-block text-[10.5px] font-semibold text-peligro no-underline">ANULADO: {f.motivo}</span>}
                        {c.clave === "detalle2" && f.estado === "rechazado" && !f.anulado && <span className="ml-1 text-[10.5px] font-semibold text-peligro">RECHAZADO{f.motivo ? `: ${f.motivo}` : ""}</span>}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {vista.hasta < visibles.length && <tr aria-hidden><td colSpan={columnas.length + 1} style={{ height: (visibles.length - vista.hasta) * ALTO, padding: 0 }} /></tr>}
              {!visibles.length && (
                <tr><td colSpan={columnas.length + 1} className="px-5 py-10 text-tinta-3">{filas.length ? "Ninguna fila coincide con los filtros." : "Todavía no hay registros en este mes. Escriba la primera fila abajo."}</td></tr>
              )}
            </tbody>

            {/* Fila de registro: siempre a la vista */}
            {!cerrado && (
              <tfoot className="sticky bottom-0 z-20">
                <tr onKeyDown={(e) => { if (e.key === "Escape" && corrigiendo && !e.defaultPrevented) cancelar(); }} className={corrigiendo ? "bg-[#fff4d6]" : "bg-[#eaf5ee]"}>
                  <td className={cx("sticky left-0 z-[3] border-r border-t-2 border-r-[#b5b5b5] border-t-[#1a7f43] p-0", corrigiendo ? "bg-[#fff4d6]" : "bg-[#eaf5ee]")}>
                    <button type="button" id="guardar-fila" onClick={guardar} disabled={guardando} aria-label={corrigiendo ? "Guardar la corrección" : "Guardar la fila"} title="Guardar (Enter)"
                      className="grid h-[34px] w-full place-items-center bg-[#1a7f43] text-white hover:bg-[#14663a] disabled:opacity-60">
                      {guardando ? <LoaderCircle className="size-4 animate-spin" /> : corrigiendo ? <Check className="size-4" /> : <Plus className="size-4" />}
                    </button>
                  </td>
                  {columnas.map((c, i) => (
                    <td key={c.clave} style={estiloFijo(i)} className={cx("border-r border-t-2 border-r-[#b5b5b5] border-t-[#1a7f43] p-0", corrigiendo ? "bg-[#fff4d6]" : "bg-[#eaf5ee]")}>
                      {celdaEntrada(c)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Mensaje de la fila y barra de estado */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#b5b5b5] bg-[#f7f7f7] px-3 py-1.5 text-[12.5px]">
          <div className="flex min-h-7 min-w-0 flex-1 flex-wrap items-center gap-2" aria-live="polite">
            {cerrado ? (
              <span className="text-tinta-2">Este mes está cerrado por gerencia: solo se consulta.</span>
            ) : errorServidor ? (
              <span role="alert" className="flex items-center gap-1.5 font-medium text-peligro"><CircleAlert className="size-4 shrink-0" aria-hidden />{errorServidor}</span>
            ) : !interpretacion.ok ? (
              tocada || intento
                ? <span role={intento ? "alert" : undefined} className={cx("flex items-center gap-1.5", intento ? "font-medium text-peligro" : "text-tinta-2")}><CircleAlert className="size-4 shrink-0" aria-hidden />{interpretacion.error}</span>
                : <span className="text-tinta-2">Escriba en la fila verde y presione Enter para guardar. Para corregir, haga clic en una fila.</span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-exito"><Check className="size-4 shrink-0" aria-hidden />{interpretacion.resumen}</span>
            )}
            {corrigiendo && (
              <span className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 font-semibold text-tinta">
                  <KeyRound className="size-4 text-aviso" aria-hidden /> Clave de corrección
                  <input id={idCampo("clave")} type="password" inputMode="numeric" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); guardar(); } }}
                    className={cx("h-8 w-24 rounded-md border bg-white px-2 text-center tracking-[0.3em] outline-none focus:border-primario focus:ring-2 focus:ring-primario/20", intento && !clave ? "border-peligro" : "border-borde-fuerte")} />
                </label>
                <button type="button" onClick={guardar} disabled={guardando} className="h-8 rounded-md bg-primario px-3 font-semibold text-white hover:bg-primario-oscuro disabled:opacity-60">Guardar corrección</button>
                <button type="button" onClick={cancelar} className="flex h-8 items-center gap-1 rounded-md px-2 font-medium text-tinta-2 hover:bg-borde/60"><X className="size-4" aria-hidden />Cancelar</button>
              </span>
            )}
          </div>
          <dl className="flex items-center gap-4 text-tinta-2">
            <div className="flex gap-1.5"><dt>{filtrando ? "Filas filtradas" : "Filas"}</dt><dd className="cifra font-semibold text-tinta">{visibles.length}</dd></div>
            <div className="flex gap-1.5"><dt>Suma de importe</dt><dd className="cifra font-semibold text-tinta">{moneda} {cifra(suma)}</dd></div>
            <div className="flex gap-1.5"><dt>Saldo</dt><dd className={cx("cifra font-bold", saldoActual < 0 ? "text-peligro" : "text-tinta")}>{moneda} {cifra(saldoActual)}</dd></div>
          </dl>
        </div>

        {/* Pestañas de meses, como las hojas del libro */}
        <nav aria-label="Meses" className="desplazable flex items-end gap-px overflow-x-auto border-t border-[#b5b5b5] bg-[#e6e6e6] px-2 pt-1 text-[12px]">
          <Desplegable aria-label="Año" valor={anio} alCambiar={(v) => router.push(enlace(`${v}-${periodo.slice(5)}`))} opciones={anios.map((a) => ({ valor: String(a), texto: String(a) }))}
            className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
          {MESES.map((m, i) => {
            const p = `${anio}-${String(i + 1).padStart(2, "0")}`;
            return <Pestana key={m} href={enlace(p, "soles")} activa={p === periodo && !esDolares}>{m.toUpperCase()}</Pestana>;
          })}
          {mayor && <Pestana href={enlace(periodo, "dolares")} activa={esDolares}>DOLARES</Pestana>}
        </nav>
      </div>

      {anular && <DialogoAnular fila={anular} alCerrar={() => setAnular(null)} alAnular={() => { setAnular(null); setSeleccion(null); }} />}
    </div>
  );

  /* ---------------- Celdas de la fila de registro ---------------- */
  function celdaEntrada(c: Columna) {
    switch (c.clave) {
      case "fecha":
        return <input id={idCampo("fecha")} type="date" aria-label="Fecha" value={fila.fecha} max="2100-12-31" onChange={(e) => poner({ fecha: e.target.value })} onKeyDown={teclaGuardar} className={campo("fecha", "px-1 text-[12px]")} />;
      case "empresa":
        return (
          <CeldaLista etiqueta="Empresa" id={idCampo("empresa")} valor={escrita.negocioId ? empresaDe(ctx.negocios, escrita.negocioId) : ""} opciones={empresas.map((n) => empresaDe(ctx.negocios, n.id))}
            alCambiar={(v) => poner({ negocioId: empresas.find((n) => empresaDe(ctx.negocios, n.id) === v)?.id ?? null })} alEnter={guardar} conError={conError("empresa")} className={campo("empresa")} />
        );
      case "concepto":
        return <CeldaLista etiqueta="Concepto" id={idCampo("concepto")} valor={fila.concepto} opciones={conceptos.map((x) => x.nombre)} alCambiar={cambiarConcepto} alEnter={guardar} conError={conError("concepto")} className={campo("concepto")} />;
      case "detalle1":
        return (
          <CeldaLista etiqueta={c.titulo} id={idCampo("detalle1")} valor={concepto && !concepto.detalles.length ? "—" : fila.detalle1} opciones={concepto?.detalles ?? []} deshabilitada={!concepto?.detalles.length}
            alCambiar={(v) => poner({ detalle1: v })} alEnter={guardar} conError={conError("detalle1")} className={campo("detalle1")} />
        );
      case "detalle2":
        return <CeldaLista libre etiqueta={c.titulo} id={idCampo("detalle2")} valor={fila.detalle2} opciones={sugerencias.detalle2} alCambiar={(v) => poner({ detalle2: v.slice(0, 300) })} alEnter={enterTexto} conError={conError("detalle2")} className={campo("detalle2")} />;
      case "responsable":
        return <CeldaLista libre etiqueta="Responsable" id={idCampo("responsable")} valor={fila.responsable} opciones={sugerencias.responsable} alCambiar={(v) => poner({ responsable: v.slice(0, 80) })} alEnter={enterTexto} conError={conError("responsable")} className={campo("responsable")} />;
      case "comprobante":
        return <input id={idCampo("comprobante")} aria-label="Comprobante" autoComplete="off" maxLength={40} value={fila.comprobante} onChange={(e) => poner({ comprobante: e.target.value.toUpperCase() })} onKeyDown={teclaGuardar} className={campo("comprobante")} />;
      case "importe":
        return (
          <input id={idCampo("importe")} aria-label="Importe" inputMode="decimal" autoComplete="off" value={fila.importe} onChange={(e) => poner({ importe: e.target.value.replace(/[^0-9.,\-−]/g, "") })}
            onBlur={() => poner({ importe: conSigno(fila.importe) })} onKeyDown={teclaGuardar} className={campo("importe", cx("cifra text-right font-semibold", leerMonto(fila.importe) < 0 && "text-[#c00000]"))} />
        );
      case "saldo": {
        const v = leerMonto(fila.importe);
        const base = corrigiendo ? null : redondeado(saldoActual + (Number.isNaN(v) ? 0 : v));
        return <span className="cifra block truncate px-1.5 text-right font-semibold text-tinta-2">{base === null ? "" : cifra(base)}</span>;
      }
    }
    if (c.tipo === "banco") {
      const b = c.bloque!;
      return (
        <input id={idCampo(c.clave)} aria-label={`${c.titulo} ${b.titulo} (${b.grupo})`} inputMode="decimal" autoComplete="off" value={fila.bancos[c.clave] ?? ""}
          onChange={(e) => poner({ bancos: { ...fila.bancos, [c.clave]: e.target.value.replace(/[^0-9.,\-−]/g, "") } })} onBlur={() => salirDeBanco(b, c.columna!)} onKeyDown={teclaGuardar}
          className={campo(c.clave, cx("cifra text-right", leerMonto(fila.bancos[c.clave]) < 0 && "text-[#c00000]"))} />
      );
    }
    return null;
  }

  /** Enter en una celda de texto libre: espera a que se guarde lo escrito y recién entonces registra. */
  function enterTexto() {
    requestAnimationFrame(() => document.getElementById("guardar-fila")?.click());
  }
}

const idCampo = (k: string) => `hoja-${k}`;
const enfocar = (k: string) => document.getElementById(idCampo(k))?.focus();
const redondeado = (n: number) => Math.round(n * 100) / 100;
const cifraEditable = (v: number) => v.toFixed(2);

function gruposDeBancos(bloques: BloqueBanco[]) {
  const grupos: { clave: string; titulo: string; columnas: number }[] = [];
  for (const b of bloques) {
    const n = b.columnas.length + 1;
    const u = grupos[grupos.length - 1];
    if (u?.titulo === b.grupo) u.columnas += n;
    else grupos.push({ clave: String(b.cuentaId), titulo: b.grupo, columnas: n });
  }
  return grupos;
}

/** Colores con los que el Excel marca cada celda. */
function claseCelda(c: Columna, f: FilaHoja, mayor: boolean, fuera: boolean): string {
  if (c.clave === "concepto") {
    if (fuera) return "";
    if (!mayor) return f.concepto === "INGRESA.FLUJO.MAYOR" ? "!bg-[#00b050] font-semibold text-black" : "";
    if (f.concepto === "Ventas") return "!bg-[#00b050] text-black";
    return f.concepto === "Flujo.menor" ? "!bg-[#ffc000] text-black" : "";
  }
  if (c.tipo === "importe") return cx("cifra text-right", !fuera && f.importe < 0 && (mayor ? "!bg-[#ffc7ce] text-[#9c0006]" : "font-medium text-[#c00000]"));
  if (c.tipo === "saldo") return cx("cifra text-right font-semibold", f.saldo < 0 && "!bg-[#ffc7ce] text-[#9c0006]");
  if (c.tipo === "banco") return cx("cifra text-right", !fuera && (f.bancos[c.clave] ?? 0) < 0 && "text-[#c00000]");
  if (c.tipo === "saldo-banco") return cx("cifra !bg-[#f3f8d6] text-right font-semibold", f.saldos[c.indice!] < 0 && "text-[#9c0006]");
  if (c.tipo === "general") return "cifra !bg-[#e8edf7] text-right font-bold";
  return "";
}

function contenidoCelda(c: Columna, f: FilaHoja): string {
  if (c.clave === "fecha") return fechaCorta(f.fecha);
  if (c.texto) return f[c.texto];
  if (c.tipo === "importe") return f.importe ? cifra(f.importe) : "";
  if (c.tipo === "saldo") return cifra(f.saldo);
  if (c.tipo === "banco") return f.bancos[c.clave] ? cifra(f.bancos[c.clave]) : "";
  if (c.tipo === "saldo-banco") return cifra(f.saldos[c.indice!]);
  return cifra(f.general);
}

function Pestana({ href, activa, children }: { href: string; activa: boolean; children: string }) {
  return (
    <Link href={href} aria-current={activa ? "page" : undefined}
      className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition", activa ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
      {children}
    </Link>
  );
}
