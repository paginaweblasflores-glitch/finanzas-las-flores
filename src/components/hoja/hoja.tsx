"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Ban, CalendarDays, Check, CircleAlert, Copy, CopyPlus, Eraser, FileSpreadsheet, FilterX, ListFilter, LoaderCircle, Pencil, Plus, Search, TriangleAlert, X } from "lucide-react";
import { guardarFila } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import { Ayuda } from "@/components/ayuda";
import { Desplegable } from "@/components/desplegable";
import {
  bloquesDeBancos, claveCelda, conceptosDeHoja, empresaDe, filaParaCorregir, interpretarMayor, interpretarMenor, leerMonto, TITULO_COLUMNA,
  type BloqueBanco, type ColumnaBanco, type ContextoHoja, type FilaEscrita, type FilaHoja, type Inicio,
} from "@/lib/hojas";
import { marcaDe } from "@/lib/marcas";
import { cx, MESES } from "@/lib/utils";
import { descargar, libroExcel, type CeldaExcel } from "@/lib/xlsx";
import { ALTO, cifra, CuerpoHoja, fechaCorta, seEscribe } from "./cuerpo-hoja";
import { useCorrido } from "@/lib/use-corrido";
import { CeldaLista } from "./celda-lista";
import { EncabezadoBanco } from "./columnas-bancos";
import { DialogoAnular } from "./dialogo-anular";
import { DialogoClave } from "./dialogo-clave";
import { FiltroColumna } from "./filtro-columna";
import { MenuFila, type OpcionMenu } from "./menu-fila";

type ClaveTexto = "fecha" | "empresa" | "concepto" | "detalle1" | "detalle2" | "responsable" | "comprobante";
export interface Columna {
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
  /** Mes ya cerrado (después de la aprobación de gerencia): no se registra y solo se corrige con contraseña. */
  cerrado: boolean;
  /** Botón adicional en la barra (entregas por confirmar). */
  extra?: ReactNode;
  /** Los 12 meses del año juntos: solo para consultar y filtrar. */
  todoAnio?: boolean;
}

/** Cada medio de pago con su color de marca; el ingreso en verde y el egreso en rojo. */
const COLOR_MAYOR: Record<ColumnaBanco, string> = {
  culqi: "bg-[#c25500] text-white", real: "bg-[#287f36] text-white", yape: "bg-[#742384] text-white", ingreso: "bg-[#287f36] text-white", egreso: "bg-[#a83232] text-white",
};
/** Grupos sin una marca conocida: un color distinto para cada uno. */
const COLOR_GRUPO = [
  "bg-[#c5dbf7] text-[#143763]", "bg-[#dccff5] text-[#42247a]", "bg-[#fbdf9f] text-[#5f3c00]",
  "bg-[#b9e6e0] text-[#0a4a44]", "bg-[#f8ccd7] text-[#761c36]", "bg-[#dbe8a9] text-[#414f0c]",
];
const POR_DEFECTO: Record<string, { detalle1?: string; detalle2?: string }> = {
  Culqi: { detalle1: "Transferencias", detalle2: "TARJETA" },
  YAPE: { detalle1: "Ingresos", detalle2: "YAPE" },
};

/** Hoja de registro con las mismas columnas, colores, listas y filtros que el Excel. La última fila es la de registro. */
export function Hoja({ variante, titulo, filas, inicio, ctx, hoy, periodo, anios, ruta, hoja = "soles", cerrado: mesCerrado, extra, todoAnio = false }: Props) {
  const router = useRouter();
  // En «Todo el año» no se registra: se consulta, se filtra y, con doble clic, se va al mes de la fila
  const cerrado = mesCerrado || todoAnio;
  const mayor = variante === "mayor";
  const esDolares = hoja === "dolares";
  const moneda = esDolares ? "US$" : "S/";
  const bloques = useMemo(() => (mayor && !esDolares ? bloquesDeBancos(ctx.cuentas) : []), [mayor, esDolares, ctx.cuentas]);
  /** El color va con el banco, no con el lugar: no cambia al elegir una empresa. */
  const nombresGrupos = useMemo(() => [...new Set(bloques.map((b) => b.grupo))], [bloques]);
  const colorGrupo = (grupo: string) => marcaDe(grupo)?.cabecera ?? COLOR_GRUPO[Math.max(0, nombresGrupos.indexOf(grupo)) % COLOR_GRUPO.length];
  const conceptos = useMemo(() => conceptosDeHoja(ctx.categorias, variante), [ctx.categorias, variante]);
  const empresas = useMemo(() => ctx.negocios.filter((n) => n.activo), [ctx.negocios]);
  /** Gerencia financiera: agrega, renombra y quita columnas de bancos desde la hoja de soles. */
  const manejaColumnas = mayor && !esDolares;

  /* ---------------- Empresa (solo flujo mayor): deja sus filas y sus cuentas ---------------- */
  const [empresa, setEmpresa] = useState<number | null>(null);
  const bloquesVista = useMemo(
    () => bloques.map((b, i) => ({ b, i })).filter(({ b, i }) =>
      (!empresa || b.negocioId === empresa)
      // Una columna quitada solo se ve en los meses donde tuvo saldo o movimientos
      && (b.activo || Math.abs(inicio.bancos[i] ?? 0) >= 0.005 || filas.some((f) => Math.abs(f.saldos[i] ?? 0) >= 0.005 || Object.keys(f.bancos).some((k) => k.startsWith(`${b.cuentaId}:`))))),
    [bloques, empresa, inicio.bancos, filas],
  );

  const columnas = useMemo<Columna[]>(() => {
    if (!mayor) {
      const c = "bg-[#0d3b42] text-white";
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
    const c = "bg-[#0d3b42] text-white";
    return [
      { clave: "fecha", titulo: "FECHA", ancho: 108, texto: "fecha", tipo: "texto", cabecera: c },
      { clave: "empresa", titulo: "EMPRESA", ancho: 132, texto: "empresa", tipo: "texto", cabecera: c },
      { clave: "concepto", titulo: "CONCEPTO", ancho: 180, texto: "concepto", tipo: "texto", cabecera: c },
      { clave: "detalle1", titulo: "DETALLE 1", ancho: 134, texto: "detalle1", tipo: "texto", cabecera: c },
      { clave: "detalle2", titulo: "DETALLE 2", ancho: 176, texto: "detalle2", tipo: "texto", cabecera: c },
      { clave: "comprobante", titulo: "COMPROBANTE", ancho: 132, texto: "comprobante", tipo: "texto", cabecera: c },
      { clave: "importe", titulo: "IMPORTE", ancho: 106, tipo: "importe", cabecera: c },
      { clave: "saldo", titulo: "SALDO", ancho: 112, tipo: "saldo", cabecera: c },
      ...bloquesVista.flatMap(({ b, i }): Columna[] => [
        ...b.columnas.map((col): Columna => ({ clave: claveCelda(b.cuentaId, col), titulo: TITULO_COLUMNA[col], ancho: 94, tipo: "banco", bloque: b, columna: col, cabecera: COLOR_MAYOR[col] })),
        { clave: `saldo-${b.cuentaId}`, titulo: b.titulo, ancho: 114, tipo: "saldo-banco", bloque: b, indice: i, cabecera: (marcaDe(b.titulo) ?? marcaDe(b.grupo))?.cabecera ?? c },
      ]),
      ...(bloques.length && !empresa ? [{ clave: "general", titulo: "GENERAL", ancho: 118, tipo: "general" as const, cabecera: c }] : []),
    ];
  }, [mayor, bloques.length, bloquesVista, empresa]);

  // Fecha, empresa y concepto quedan fijos al desplazarse hacia los bancos
  const fijas = mayor && !esDolares ? 3 : 0;
  const ANCHO_NUM = 54;
  const anchoTotal = ANCHO_NUM + columnas.reduce((s, c) => s + c.ancho, 0);
  const estilosFijos = useMemo(
    () => columnas.map((_, i): CSSProperties | undefined =>
      (i < fijas ? { position: "sticky", left: ANCHO_NUM + columnas.slice(0, i).reduce((s, c) => s + c.ancho, 0), zIndex: 2 } : undefined)),
    [columnas, fijas],
  );
  const estiloFijo = (i: number) => estilosFijos[i];
  /** Última columna fija: lleva el borde que la separa al desplazarse. */
  const finFija = (i: number) => fijas > 0 && i === fijas - 1 && "fija-fin";

  /* ---------------- Autofiltro ---------------- */
  const [filtros, setFiltros] = useState<Partial<Record<ClaveTexto, Set<string>>>>({});
  const [busqueda, setBusqueda] = useState("");
  const buscado = useDeferredValue(busqueda);
  const numeradas = useMemo(() => filas.map((f, i) => ({ f, n: i + 1 })), [filas]);
  const visibles = useMemo(
    () => {
      const palabras = llano(buscado).split(/\s+/).filter(Boolean);
      return numeradas.filter(({ f }) => (!empresa || f.negocioId === empresa)
        && (Object.entries(filtros) as [ClaveTexto, Set<string>][]).every(([k, s]) => s.has(f[k]))
        && (!palabras.length || contiene(f, palabras)));
    },
    [numeradas, filtros, empresa, buscado],
  );
  const valoresDe = useCallback(
    (k: ClaveTexto) => [...new Set(filas.map((f) => f[k]))].sort((a, b) => a.localeCompare(b, "es", { numeric: true })),
    [filas],
  );
  const filtrando = Object.keys(filtros).length > 0 || Boolean(empresa) || Boolean(buscado.trim());
  const quitarFiltros = () => { setFiltros({}); setEmpresa(null); setBusqueda(""); };

  /* ---------------- Desplazamiento ----------------
     La tabla queda anclada a la ventana y no se mueve: al desplazarse solo cambian las filas que muestra.
     Así nunca aparece un hueco en blanco, por rápido que se mueva la barra. */
  const caja = useRef<HTMLDivElement>(null);
  useCorrido(caja);
  const [medidas, setMedidas] = useState<{ ventana: number; fijo: number } | null>(null);
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const t = el.querySelector("table")!;
    const medir = () => {
      const fijo = (t.tHead?.offsetHeight ?? 0) + (t.tFoot?.offsetHeight ?? 0);
      setMedidas((m) => (m?.ventana === el.clientHeight && m.fijo === fijo ? m : { ventana: el.clientHeight, fijo }));
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, [cerrado]);
  // Sin registros en el mes, la fila de registro va pegada al saldo anterior (sin aviso en medio)
  const altoFilas = visibles.length ? visibles.length * ALTO : filas.length ? 90 : 0;
  // Lo que sobra de la ventana, debajo de la fila de registro, va en gris (ahí no se escribe)
  const relleno = medidas ? Math.max(0, medidas.ventana - medidas.fijo - altoFilas) : 0;
  const altoTotal = (medidas?.fijo ?? 132) + altoFilas + relleno;
  const altoCuerpo = medidas ? Math.max(0, medidas.ventana - medidas.fijo) : null;

  /* ---------------- Fila de registro ---------------- */
  const vacia = useCallback((): FilaEscrita => ({
    fecha: hoy.startsWith(periodo) ? hoy : `${periodo}-01`, negocioId: null, concepto: "", detalle1: "", detalle2: "", responsable: "", comprobante: "", importe: "", bancos: {},
  }), [hoy, periodo]);
  const [registro, setRegistro] = useState<FilaEscrita>(vacia);
  // Corrección: la fila se edita en su mismo lugar, sin tocar lo que haya a medio escribir en la fila de registro
  const [correccion, setCorreccion] = useState<{ f: FilaHoja; celda: string; fila: FilaEscrita; clave: string | null; cambiada: boolean } | null>(null);
  const corrigiendo = correccion?.f ?? null;
  const fila = correccion?.fila ?? registro;
  const [pedirClave, setPedirClave] = useState<{ f: FilaHoja; celda: string; alGuardar?: boolean } | null>(null);
  const [intento, setIntento] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const elegir = useCallback((id: number) => setSeleccion(id), []);
  const [nueva, setNueva] = useState<number | null>(null);
  const [anular, setAnular] = useState<FilaHoja | null>(null);
  const [guardando, iniciar] = useTransition();

  const escrita: FilaEscrita = { ...fila, negocioId: fila.negocioId ?? empresa };
  const interpretacion = mayor ? interpretarMayor(escrita, ctx) : interpretarMenor(escrita, ctx);
  const tocada = Boolean(fila.concepto || fila.detalle2 || fila.responsable || fila.comprobante || fila.importe || Object.values(fila.bancos).some(Boolean));
  /** Otra fila del mes con el mismo comprobante, concepto, detalle e importe: puede ser un registro repetido. */
  const parecida = useMemo(() => {
    if (corrigiendo || !interpretacion.ok) return null;
    const monto = leerMonto(registro.importe);
    const recibo = llano(registro.comprobante);
    if (!recibo || Number.isNaN(monto) || !monto) return null;
    const i = filas.findIndex((f) => !f.anulado && f.estado !== "rechazado" && f.concepto === registro.concepto && f.detalle1 === registro.detalle1
      && Math.abs(Math.abs(f.importe) - Math.abs(monto)) < 0.005 && llano(f.comprobante) === recibo);
    return i < 0 ? null : i + 1;
  }, [corrigiendo, interpretacion.ok, registro, filas]);
  const conError = (k: string) => intento && !interpretacion.ok && interpretacion.celda === k;

  const concepto = conceptos.find((c) => c.nombre === fila.concepto);
  const poner = (c: Partial<FilaEscrita>) => {
    setErrorServidor(null);
    if (correccion) setCorreccion((x) => x && { ...x, fila: { ...x.fila, ...c }, cambiada: true });
    else setRegistro((f) => ({ ...f, ...c }));
  };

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

  /** Mes cerrado: se corrige solo con la contraseña. Un mes terminado sin cerrar se corrige libremente. */
  const finalizado = cerrado;

  function cancelar() {
    setCorreccion(null);
    setIntento(false);
    setErrorServidor(null);
  }

  const corrigeLibre = Boolean(correccion) && !pedirClave && !guardando;
  useEffect(() => {
    if (!corrigeLibre) return;
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setCorreccion(null);
      setIntento(false);
      setErrorServidor(null);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [corrigeLibre]);

  const abrir = useCallback((f: FilaHoja, celda: string, clave: string | null) => {
    setPedirClave(null);
    setSeleccion(f.id);
    setIntento(false);
    setErrorServidor(null);
    setCorreccion({ f, celda, fila: filaParaCorregir(f), clave, cambiada: false });
  }, []);

  const idCorregida = corrigiendo?.id ?? null;
  const cambiada = correccion?.cambiada ?? false;
  const corregir = useCallback((f: FilaHoja, celda: string) => {
    if (todoAnio) return router.push(`${ruta}?periodo=${f.fecha.slice(0, 7)}${hoja === "dolares" ? "&hoja=dolares" : ""}`);
    if (f.id === idCorregida) return;
    if (cambiada) return avisar("Primero guarde la corrección abierta (Enter) o cancélela (Esc).", "error");
    if (f.anulado || f.estado === "rechazado") return avisar("Esa fila está anulada.", "error");
    if (!f.propia) return avisar("Esa fila la registró otro usuario: solo quien la registró puede corregirla.", "error");
    if (finalizado) setPedirClave({ f, celda });
    else abrir(f, celda, null);
  }, [todoAnio, router, ruta, hoja, idCorregida, cambiada, finalizado, abrir]);

  // Al abrir la corrección, el cursor queda en la celda del doble clic
  const celdaInicial = correccion?.celda;
  useEffect(() => {
    if (idCorregida === null || !celdaInicial) return;
    const el = document.getElementById(idCampo(celdaInicial)) ?? document.getElementById(idCampo("importe"));
    el?.focus({ preventScroll: true });
    if (el instanceof HTMLInputElement && el.type !== "date") el.select();
  }, [idCorregida, celdaInicial]);

  function guardar(clave = correccion?.clave ?? null) {
    if (guardando) return;
    setIntento(true);
    if (!interpretacion.ok) {
      enfocar(interpretacion.celda);
      return;
    }
    iniciar(async () => {
      const r = await guardarFila({ id: idCorregida, variante, hoja, fila: escrita, clave: correccion ? clave : null });
      if (!r.ok) {
        // La fecha nueva cae en un mes finalizado: falta la contraseña
        if (r.clave && correccion && !clave) setPedirClave({ f: correccion.f, celda: correccion.celda, alGuardar: true });
        else setErrorServidor(r.error);
        return;
      }
      // Una corrección se puede deshacer: vuelve a guardar la fila como estaba (queda en el historial)
      const previa = correccion ? filaParaCorregir(correccion.f) : null;
      const deshacer = previa && (mayor ? interpretarMayor(previa, ctx) : interpretarMenor(previa, ctx)).ok ? {
        texto: "Deshacer",
        hacer: () => startTransition(async () => {
          const d = await guardarFila({ id: idCorregida, variante, hoja, fila: previa, clave });
          avisar(d.ok ? "La fila volvió a como estaba." : d.error, d.ok ? "exito" : "error");
        }),
      } : undefined;
      avisar(r.mensaje ?? "Guardado.", "exito", deshacer);
      setNueva(r.id ?? null);
      setIntento(false);
      setErrorServidor(null);
      if (correccion) setCorreccion(null);
      else {
        // La siguiente fila empieza con la misma fecha y empresa
        setRegistro({ ...vacia(), fecha: fila.fecha, negocioId: fila.negocioId });
        requestAnimationFrame(() => enfocar("concepto"));
      }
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

  /*
   * Enter, como en Excel: mientras a la fila le falten datos pasa a la siguiente celda;
   * con la fila completa la guarda. En una corrección, Enter guarda como siempre.
   */
  const desdeCelda = useRef<string | null>(null);
  const avanzarDesde = (clave: string) => {
    desdeCelda.current = clave;
    // Apenas se pinta lo recién escrito o elegido, sin esperar al siguiente cuadro
    setTimeout(() => document.getElementById("avanzar-fila")?.click(), 0);
  };
  function avanzar() {
    if (corrigiendo || interpretacion.ok) return guardar();
    const orden = columnas.filter(seEscribe).map((c) => c.clave);
    const aqui = orden.indexOf(desdeCelda.current ?? "");
    // Lo que falta quedó atrás: vuelve a esa celda y dice qué falta
    const falta = interpretacion.celda ? orden.indexOf(interpretacion.celda) : -1;
    if (falta >= 0 && falta <= aqui) return guardar();
    for (let i = aqui + 1; i < orden.length; i++) {
      const el = document.getElementById(idCampo(orden[i]));
      if (el instanceof HTMLInputElement && !el.disabled) {
        el.focus();
        if (el.type !== "date") el.select();
        return;
      }
    }
    guardar(); // última celda: muestra lo que falta
  }
  const teclaGuardar = (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const clave = (e.target as HTMLElement).id.replace(/^hoja-/, "");
    (e.target as HTMLElement).blur();
    avanzarDesde(clave);
  };

  /* ---------------- Borrador: lo escrito no se pierde al cambiar de módulo o recargar ---------------- */
  const llaveBorrador = `fila-${variante}-${hoja}-${ctx.cajaId}-${periodo}`;
  useEffect(() => {
    if (cerrado) return;
    let guardado: FilaEscrita | null = null;
    try { guardado = JSON.parse(sessionStorage.getItem(llaveBorrador) ?? "null"); } catch { /* sin borrador */ }
    if (guardado) queueMicrotask(() => setRegistro(guardado));
  }, [cerrado, llaveBorrador]);
  const registroTocado = Boolean(registro.concepto || registro.detalle2 || registro.responsable || registro.comprobante || registro.importe || Object.values(registro.bancos).some(Boolean));
  const estrenado = useRef(false);
  useEffect(() => {
    if (cerrado) return;
    // El primer pase todavía no trae el borrador: no se borra
    if (!registroTocado && !estrenado.current) return;
    estrenado.current = true;
    try {
      if (registroTocado) sessionStorage.setItem(llaveBorrador, JSON.stringify(registro));
      else sessionStorage.removeItem(llaveBorrador);
    } catch { /* sin espacio o en privado: se sigue sin borrador */ }
  }, [cerrado, llaveBorrador, registro, registroTocado]);

  // Recargar o cerrar la pestaña con una corrección a medias: el navegador pregunta antes
  useEffect(() => {
    if (!cambiada) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [cambiada]);

  function limpiar() {
    const antes = registro;
    setIntento(false);
    setErrorServidor(null);
    setRegistro(vacia());
    avisar("Fila limpia.", "exito", { texto: "Deshacer", hacer: () => setRegistro(antes) });
    enfocar(mayor ? "empresa" : "concepto");
  }

  /** Copia una fila en la de registro. El comprobante no se repite, salvo al volver a registrar una anulada. */
  function duplicar(f: FilaHoja) {
    if (correccion || registroTocado) return avisar("Primero guarde o limpie la fila que está escribiendo.", "error");
    const fuera = f.anulado || f.estado === "rechazado";
    const copia = filaParaCorregir(f);
    setRegistro(fuera ? copia : { ...copia, fecha: vacia().fecha, comprobante: "" });
    setSeleccion(null);
    setIntento(false);
    enfocar(fuera ? "importe" : "comprobante");
  }

  /* ---------------- Opciones de la fila ---------------- */
  const [menu, setMenu] = useState<{ f: FilaHoja; n: number; celda: string; x: number; y: number } | null>(null);
  const abrirMenu = useCallback((f: FilaHoja, n: number, celda: string, x: number, y: number) => {
    setSeleccion(f.id);
    setMenu({ f, n, celda, x, y });
  }, []);
  const cerrarMenu = useCallback(() => setMenu(null), []);

  /** Por qué no se puede corregir ni anular una fila; null si se puede. */
  const impedimento = (f: FilaHoja) =>
    f.anulado ? "Ya está anulada" : f.estado === "rechazado" ? "Fue rechazada" : !f.propia ? "La registró otro usuario" : null;

  function opcionesDe({ f, celda }: { f: FilaHoja; celda: string }): OpcionMenu[] {
    const fuera = f.anulado || f.estado === "rechazado";
    const c = columnas.find((x) => x.clave === celda) ?? columnas[0];
    const valor = c.clave === "fecha" ? fechaCorta(f.fecha) : c.texto ? f[c.texto].toUpperCase() : c.tipo === "importe" ? cifra(f.importe) : c.tipo === "saldo" ? cifra(f.saldo)
      : c.tipo === "banco" ? cifra(f.bancos[c.clave] ?? 0) : c.tipo === "saldo-banco" ? cifra(f.saldos[c.indice!]) : cifra(f.general);
    const comunes: OpcionMenu[] = [
      ...(c.texto && valor ? [{ texto: `Ver solo ${valor}`, icono: ListFilter, hacer: () => setFiltros((x) => ({ ...x, [c.texto!]: new Set([f[c.texto!]]) })) }] : []),
      ...(valor ? [{ texto: `Copiar ${valor}`, icono: Copy, hacer: () => { navigator.clipboard.writeText(valor).then(() => avisar("Copiado."), () => avisar("No se pudo copiar.", "error")); } }] : []),
    ];
    if (todoAnio) return [{ texto: "Ir a su mes", icono: CalendarDays, hacer: () => corregir(f, celda) }, ...comunes];
    return [
      { texto: "Corregir", icono: Pencil, tecla: "F2", impide: impedimento(f), hacer: () => corregir(f, seEscribe(c) && celda !== "concepto" ? celda : "importe") },
      { texto: fuera ? "Volver a registrar" : "Duplicar", icono: CopyPlus, impide: cerrado ? "El mes está cerrado" : null, hacer: () => duplicar(f) },
      ...comunes,
      { texto: "Anular", icono: Ban, tecla: "Supr", peligro: true, impide: impedimento(f), hacer: () => setAnular(f) },
    ];
  }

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
  const numeroElegida = elegida ? filas.indexOf(elegida) + 1 : 0;

  /** Lleva a la fila elegida cuando quedó fuera de la vista; si un filtro la oculta, lo quita. */
  function irAElegida() {
    const i = visibles.findIndex(({ f }) => f.id === elegida?.id);
    const oculta = i < 0;
    if (oculta) quitarFiltros();
    const y = (oculta ? numeroElegida - 1 : i) * ALTO;
    const mover = () => caja.current?.scrollTo({ top: Math.max(0, y - (altoCuerpo ?? 0) / 2 + ALTO) });
    if (oculta) setTimeout(mover, 100);
    else mover();
  }

  /* ---------------- Teclado: Ctrl+F busca en toda la hoja; con una fila elegida, flechas, F2, Supr y Esc ---------------- */
  const buscador = useRef<HTMLInputElement>(null);
  const alTeclear = useRef<(e: globalThis.KeyboardEvent) => void>(() => {});
  useEffect(() => {
    alTeclear.current = (e) => {
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        // El buscador del navegador solo vería las filas dibujadas
        e.preventDefault();
        buscador.current?.focus();
        return buscador.current?.select();
      }
      const t = e.target as HTMLElement;
      if (!elegida || corrigiendo || e.defaultPrevented || t.matches("input, textarea, select, [role=combobox]")) return;
      if (e.key === "Escape") return setSeleccion(null);
      if (e.key === "F2") { e.preventDefault(); return corregir(elegida, "importe"); }
      if (e.key === "Delete" && !todoAnio) {
        const no = impedimento(elegida);
        return no ? avisar(`No se puede anular. ${no}.`, "error") : setAnular(elegida);
      }
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const i = visibles.findIndex(({ f }) => f.id === elegida.id);
      const j = Math.max(0, Math.min(visibles.length - 1, i + (e.key === "ArrowUp" ? -1 : 1)));
      if (i < 0 || !visibles[j]) return;
      setSeleccion(visibles[j].f.id);
      const el = caja.current;
      if (!el || altoCuerpo === null) return;
      if (j * ALTO < el.scrollTop) el.scrollTop = j * ALTO;
      else if ((j + 1) * ALTO > el.scrollTop + altoCuerpo) el.scrollTop = (j + 1) * ALTO - altoCuerpo;
    };
  });
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => alTeclear.current(e);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const anio = periodo.slice(0, 4);
  const enlace = (p: string, h: string = hoja, todo = false) => `${ruta}?periodo=${p}${h === "dolares" ? "&hoja=dolares" : ""}${todo ? "&todo=1" : ""}`;
  const nombreMes = todoAnio ? `Todo el año ${anio}` : `${MESES[Number(periodo.slice(5)) - 1]} ${anio}`;

  /** El mes en un Excel con las mismas columnas de la hoja. Con filtros puestos, solo lo que se ve. */
  function descargarExcel() {
    const celda = (c: Columna, f: FilaHoja): CeldaExcel => {
      const fuera = f.anulado || f.estado === "rechazado";
      if (c.clave === "fecha") return { fecha: f.fecha };
      if (c.clave === "detalle2") {
        // Sin monto en su columna, para que no altere las sumas que se hagan en el Excel
        const nota = fuera
          ? `${f.anulado ? "ANULADO" : "RECHAZADO"}${f.motivo ? `: ${f.motivo}` : ""}${f.importe ? ` (${moneda} ${cifra(f.importe)})` : ""}`
          : f.estado === "pendiente" ? "POR CONFIRMAR" : "";
        return [f.detalle2, nota].filter(Boolean).join(" · ").toUpperCase();
      }
      if (c.texto) return f[c.texto].toUpperCase();
      if (c.tipo === "importe") return fuera ? "" : f.importe || "";
      if (c.tipo === "banco") return fuera ? "" : f.bancos[c.clave] || "";
      return c.tipo === "saldo" ? f.saldo : c.tipo === "saldo-banco" ? f.saldos[c.indice!] : f.general;
    };
    const inicial = (c: Columna): CeldaExcel =>
      c.clave === "concepto" ? "SALDO ANTERIOR"
        : c.tipo === "saldo" ? inicio.caja
        : c.tipo === "saldo-banco" ? inicio.bancos[c.indice!]
        : c.tipo === "general" ? bloques.reduce((s, b, j) => s + (b.enGeneral ? inicio.bancos[j] : 0), 0) : "";
    const totalDe = (c: Columna): CeldaExcel =>
      c.clave === "concepto" ? (todoAnio ? "TOTAL DEL AÑO" : "TOTAL DEL MES")
        : c.tipo === "importe" ? suma
        : c.tipo === "banco" ? vivas.reduce((s, { f }) => s + (f.bancos[c.clave] ?? 0), 0) : "";

    const elegidaEmpresa = empresa ? empresaDe(ctx.negocios, empresa) : "";
    const mes = nombreMes.toUpperCase();
    const titulos = Array<string>(columnas.length + 1).fill("");
    titulos[0] = [titulo, mes, elegidaEmpresa, Object.keys(filtros).length || buscado.trim() ? "CON FILTROS" : ""].filter(Boolean).join(" · ");
    let lugar = 9;
    for (const g of gruposDeBancos(bloquesVista.map((x) => x.b))) { titulos[lugar] = g.titulo; lugar += g.columnas; }

    descargar(libroExcel({
      hoja: esDolares ? `DOLARES ${mes}` : mes,
      titulos,
      columnas: [
        { titulo: "N.º", ancho: 6, fondo: "F0F0F0", letraBlanca: false },
        ...columnas.map((c) => ({
          titulo: c.titulo, ancho: Math.round(c.ancho / (c.clave === "detalle2" ? 4.5 : 7)),
          fondo: c.cabecera?.match(/#([0-9a-f]{6})/i)?.[1] ?? "F0F0F0", letraBlanca: Boolean(c.cabecera?.includes("text-white")),
        })),
      ],
      filas: [
        { celdas: ["", ...columnas.map(inicial)], negrita: true },
        ...visibles.map(({ f, n }) => ({ celdas: [{ entero: n }, ...columnas.map((c) => celda(c, f))] })),
        { celdas: ["", ...columnas.map(totalDe)], negrita: true },
      ],
      fijas: fijas ? fijas + 1 : 0,
    }), `${["flujo", variante, esDolares && "dolares", elegidaEmpresa.toLowerCase().replace(/\s+/g, "-"), todoAnio ? anio : periodo].filter(Boolean).join("-")}.xlsx`);
  }

  const campo = (k: string, extra?: string) =>
    cx("w-full bg-transparent px-1.5 text-[12.5px] uppercase outline-none placeholder:text-tinta-3 focus:bg-white focus:shadow-[inset_0_0_0_2px_#1a7f43] disabled:cursor-not-allowed disabled:bg-black/5", corrigiendo ? "h-[29px]" : "h-[34px]",
      conError(k) && "bg-peligro-suave shadow-[inset_0_0_0_2px_var(--color-peligro)]", extra);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Barra de la hoja */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-bold uppercase tracking-tight text-tinta">
          {mayor ? "Flujo mayor" : "Flujo de caja"}
          <span className="ml-2 text-sm font-medium text-tinta-3">{nombreMes}</span>
        </h1>
        {mayor && (
          <label className="flex items-center gap-2 text-sm font-medium uppercase text-tinta-2">
            Empresa
            <Desplegable
              aria-label="Empresa"
              valor={empresa ? String(empresa) : ""}
              alCambiar={(v) => setEmpresa(Number(v) || null)}
              opciones={[{ valor: "", texto: "TODAS LAS EMPRESAS" }, ...empresas.map((n) => ({ valor: String(n.id), texto: empresaDe(ctx.negocios, n.id) }))]}
              className="h-9 w-[200px] rounded-lg border border-borde-fuerte bg-white px-3 text-sm"
            />
          </label>
        )}
        {extra}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-tinta-3" aria-hidden />
          <input ref={buscador} type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { setBusqueda(""); e.currentTarget.blur(); } }}
            placeholder="Buscar" aria-label="Buscar en la hoja" title="Ctrl + F" autoComplete="off"
            className="h-9 w-[190px] rounded-lg border border-borde-fuerte bg-white pl-8 pr-8 text-sm outline-none focus:border-primario focus:ring-4 focus:ring-primario/15" />
          {busqueda && <button type="button" onClick={() => { setBusqueda(""); buscador.current?.focus(); }} aria-label="Borrar la búsqueda" className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-tinta-3 hover:text-tinta"><X className="size-4" aria-hidden /></button>}
        </div>
        {(Object.keys(filtros).length > 0 || empresa !== null) && (
          <button type="button" onClick={quitarFiltros} className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-tinta-2 hover:bg-superficie">
            <FilterX className="size-4" aria-hidden /> Quitar filtros
          </button>
        )}
        <button type="button" onClick={descargarExcel} disabled={!visibles.length} title={visibles.length ? undefined : "No hay registros para descargar"}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-45">
          <FileSpreadsheet className="size-4 text-exito" aria-hidden /> Descargar Excel
        </button>
        <Ayuda temas={temasAyuda(mayor)} />
      </div>

      {/* La hoja */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
        <div ref={caja} className="desplazable relative min-h-0 flex-1 overflow-auto [overflow-anchor:none]">
          <div style={{ height: altoTotal, width: mayor && !esDolares ? anchoTotal : "100%", minWidth: anchoTotal }}>
          <div className="sticky top-0 overflow-y-clip" style={{ height: medidas ? Math.min(altoTotal, medidas.ventana) : `min(${altoTotal}px, calc(100dvh - 11.5rem))` }}>
          <table aria-label={titulo} aria-rowcount={filas.length} className="border-separate border-spacing-0 text-[12.5px] uppercase text-[#1b1b1b]" style={{ width: "100%", tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: ANCHO_NUM }} />
              {columnas.map((c) => <col key={c.clave} style={{ width: c.ancho }} />)}
            </colgroup>
            <thead className="sticky top-0 z-20">
              <tr>
                <th className="sticky left-0 z-[3] border-b border-r border-[#b5b5b5] bg-[#f0f0f0]" aria-hidden />
                {fijas > 0 && bloquesVista.length > 0 ? (
                  // Con bancos: el título queda fijo sobre las columnas fijas y el color de un banco nunca las tapa
                  <>
                    <th colSpan={fijas} style={{ left: estiloFijo(0)?.left }} className="fija-fin sticky z-[3] h-8 border-b border-[#b5b5b5] bg-white text-center text-[14px] font-bold tracking-wide">{titulo}</th>
                    <th colSpan={8 - fijas} aria-hidden className="border-b border-r border-[#b5b5b5] bg-white" />
                  </>
                ) : (
                  <th colSpan={8} className="h-8 border-b border-r border-[#b5b5b5] bg-white text-center text-[14px] font-bold tracking-wide">{titulo}</th>
                )}
                {gruposDeBancos(bloquesVista.map((x) => x.b)).map((g) => (
                  <th key={g.clave} colSpan={g.columnas} className={cx("border-b border-r border-[#b5b5b5] px-1 text-center text-[12px] font-bold", colorGrupo(g.titulo))}>{g.titulo}</th>
                ))}
                {columnas.some((c) => c.tipo === "general") && <th className="border-b border-r border-[#b5b5b5] bg-white text-center text-[12px] font-bold">TOTAL</th>}
              </tr>
              <tr>
                <th scope="col" className="sticky left-0 z-[3] h-9 border-b border-r border-[#b5b5b5] bg-[#f0f0f0] text-[11px] font-medium text-[#555]">N.º</th>
                {columnas.map((c, i) => (
                  <th key={c.clave} scope="col" style={estiloFijo(i)} className={cx("border-b border-r border-[#b5b5b5] p-0 text-center font-bold", c.cabecera, estiloFijo(i) && "fija-oscura", finFija(i))}>
                    {c.texto ? (
                      // Clic en el título: lista para filtrar
                      <FiltroColumna
                        comoTitulo
                        titulo={c.titulo}
                        valores={() => valoresDe(c.texto!)}
                        marcados={filtros[c.texto] ?? null}
                        formato={c.texto === "fecha" ? fechaCorta : undefined}
                        alCambiar={(s) => setFiltros((f) => { const n = { ...f }; if (s) n[c.texto!] = s; else delete n[c.texto!]; return n; })}
                      />
                    ) : c.tipo === "saldo-banco" && manejaColumnas ? <EncabezadoBanco bloque={c.bloque!} negocios={empresas} />
                      : <span className="block truncate px-1.5">{c.titulo}</span>}
                  </th>
                ))}
              </tr>
              {/* Saldo con el que empieza el mes */}
              <tr className="font-semibold">
                <td className="sticky left-0 z-[3] h-[28px] border-b border-r border-[#b5b5b5] bg-[#f0f0f0]" />
                {columnas.map((c, i) => (
                  <td key={c.clave} style={estiloFijo(i)} className={cx("border-b border-r border-[#b5b5b5] bg-[#fafafa] px-1.5", c.tipo !== "texto" && "cifra text-right", finFija(i))}>
                    {c.clave === "concepto" ? "Saldo anterior"
                      : c.tipo === "saldo" ? cifra(inicio.caja)
                      : c.tipo === "saldo-banco" ? cifra(inicio.bancos[c.indice!])
                      : c.tipo === "general" ? cifra(bloques.reduce((s, b, j) => s + (b.enGeneral ? inicio.bancos[j] : 0), 0))
                      : ""}
                  </td>
                ))}
              </tr>
            </thead>

            <CuerpoHoja
              caja={caja} filas={visibles} columnas={columnas} estilos={estilosFijos} mayor={mayor} alto={altoCuerpo}
              seleccion={seleccion} correccion={corrigiendo && { id: corrigiendo.id, celda: celdaEntrada }} nueva={nueva} alElegir={elegir} alCorregir={corregir} alMenu={abrirMenu}
              vacio={filas.length ? "Ninguna fila coincide con lo que busca." : ""}
            />

            {/* Fila de registro: siempre a la vista */}
            {!cerrado && (
              <tfoot className="sticky bottom-0 z-20">
                <tr className="bg-[#eaf5ee]">
                  <td className="sticky left-0 z-[3] border-b border-r border-t-2 border-b-[#b5b5b5] border-r-[#b5b5b5] border-t-[#1a7f43] bg-[#eaf5ee] p-0">
                    <button type="button" onClick={() => guardar()} disabled={guardando || Boolean(corrigiendo)} aria-label="Guardar la fila"
                      className="grid h-[34px] w-full place-items-center bg-[#1a7f43] text-white hover:bg-[#14663a] disabled:opacity-60">
                      {guardando && !corrigiendo ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                    </button>
                  </td>
                  {columnas.map((c, i) => (
                    <td key={c.clave} style={estiloFijo(i)} className={cx("border-b border-r border-t-2 border-b-[#b5b5b5] border-r-[#b5b5b5] border-t-[#1a7f43] bg-[#eaf5ee] p-0", finFija(i))}>
                      {!corrigiendo && celdaEntrada(c)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
          {/* Debajo de la fila de registro no se escribe: gris, sin cuadrícula */}
          {relleno > 0 && <div aria-hidden className="bg-[#f3f4f6]" style={{ height: relleno }} />}
          </div>
          </div>
        </div>

        <button type="button" id="avanzar-fila" hidden tabIndex={-1} onClick={avanzar} />
        {/* Mensaje de la fila y barra de estado */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#b5b5b5] bg-[#f7f7f7] px-3 py-1.5 text-[12.5px]">
          <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-2" aria-live="polite">
            {(corrigiendo || (!cerrado && !todoAnio)) && (
              <span className="mr-1 flex items-center gap-2">
                <button type="button" onClick={() => guardar()} disabled={guardando || !interpretacion.ok}
                  className="flex h-8 items-center gap-1.5 rounded-md bg-[#1a7f43] px-4 font-semibold text-white hover:bg-[#14663a] disabled:cursor-not-allowed disabled:bg-[#d5d9de] disabled:text-tinta-3">
                  {guardando && <LoaderCircle className="size-4 animate-spin" aria-hidden />}Guardar
                </button>
                {corrigiendo ? <button type="button" onClick={cancelar} className={botonPie}><X className="size-4" aria-hidden />Cancelar</button>
                  : tocada && <button type="button" onClick={limpiar} disabled={guardando} className={botonPie}><Eraser className="size-4" aria-hidden />Limpiar</button>}
              </span>
            )}
            {elegida && !corrigiendo && !tocada && !todoAnio ? (
              <span className="flex flex-wrap items-center gap-1">
                <button type="button" onClick={irAElegida} title="Ir a la fila" className="mr-1 flex h-8 items-center gap-1.5 rounded-md bg-[#cfe8eb] px-2.5 text-tinta hover:bg-[#b9dce0]">
                  <span className="font-semibold">Fila {numeroElegida} elegida</span>
                  <span className="hidden max-w-[210px] truncate text-tinta-2 xl:inline">{elegida.concepto.toUpperCase()} {cifra(elegida.importe)}</span>
                </button>
                {impedimento(elegida) ? <span className="mr-1 text-tinta-2">{impedimento(elegida)}</span>
                  : <button type="button" onClick={() => corregir(elegida, "importe")} className={botonPie}><Pencil className="size-4" aria-hidden />Corregir</button>}
                {!cerrado && <button type="button" onClick={() => duplicar(elegida)} className={botonPie}><CopyPlus className="size-4" aria-hidden />{elegida.anulado || elegida.estado === "rechazado" ? "Volver a registrar" : "Duplicar"}</button>}
                {!impedimento(elegida) && <button type="button" onClick={() => setAnular(elegida)} className={cx(botonPie, "!text-peligro hover:!bg-peligro-suave")}><Ban className="size-4" aria-hidden />Anular</button>}
                <button type="button" onClick={() => setSeleccion(null)} title="Esc" className={botonPie}><X className="size-4" aria-hidden />Cancelar</button>
              </span>
            ) : todoAnio ? (
              <span className="text-tinta-2">Solo consulta. Doble clic en una fila para ir a su mes.</span>
            ) : cerrado && !corrigiendo ? (
              <span className="text-tinta-2">Mes cerrado. Elija una fila para corregirla o anularla.</span>
            ) : errorServidor ? (
              <span role="alert" className="flex items-center gap-1.5 font-medium text-peligro"><CircleAlert className="size-4 shrink-0" aria-hidden />{errorServidor}</span>
            ) : !interpretacion.ok ? (
              tocada || intento
                ? <span role={intento ? "alert" : undefined} className={cx("flex items-center gap-1.5", intento ? "font-medium text-peligro" : "text-tinta-2")}><CircleAlert className="size-4 shrink-0" aria-hidden />{interpretacion.error}</span>
                : <span className="text-tinta-2">{filas.length > 0 && "Elija una fila para corregirla o anularla."}</span>
            ) : parecida ? (
              <span role="status" className="flex items-center gap-1.5 font-medium text-aviso"><TriangleAlert className="size-4 shrink-0" aria-hidden />Puede estar repetida: la fila {parecida} tiene el mismo comprobante e importe.</span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-exito"><Check className="size-4 shrink-0" aria-hidden />{interpretacion.resumen}</span>
            )}
          </div>
          <dl className="flex items-center gap-4 text-tinta-2">
            <div className="flex gap-1.5"><dt>{filtrando ? "Filas filtradas" : "Total de filas"}</dt><dd className="cifra font-semibold text-tinta">{visibles.length}</dd></div>
            <div className="flex gap-1.5"><dt>Suma de importe</dt><dd className="cifra font-semibold text-tinta">{moneda} {cifra(suma)}</dd></div>
            <div className="flex gap-1.5"><dt>Saldo</dt><dd className={cx("cifra font-bold", saldoActual < 0 ? "text-peligro" : "text-tinta")}>{moneda} {cifra(saldoActual)}</dd></div>
          </dl>
        </div>

        {/* Pestañas de meses, como las hojas del libro */}
        <nav aria-label="Meses" className="desplazable flex items-end gap-px overflow-x-auto border-t border-[#b5b5b5] bg-[#e6e6e6] px-2 pt-1 text-[12px]">
          <Desplegable aria-label="Año" valor={anio} alCambiar={(v) => router.push(enlace(`${v}-${periodo.slice(5)}`, hoja, todoAnio))} opciones={anios.map((a) => ({ valor: String(a), texto: String(a) }))}
            className="mb-1 mr-2 h-7 w-[78px] shrink-0 rounded border border-[#b5b5b5] bg-white px-2 text-[12px] font-semibold" />
          {!esDolares && <Pestana href={enlace(periodo, "soles", true)} activa={todoAnio}>TODO EL AÑO</Pestana>}
          {MESES.map((m, i) => {
            const p = `${anio}-${String(i + 1).padStart(2, "0")}`;
            return <Pestana key={m} href={enlace(p, "soles")} activa={p === periodo && !esDolares && !todoAnio}>{m.toUpperCase()}</Pestana>;
          })}
          {mayor && <Pestana href={enlace(periodo, "dolares")} activa={esDolares}>DOLARES</Pestana>}
        </nav>
      </div>

      {menu && <MenuFila x={menu.x} y={menu.y} titulo={`Fila ${menu.n}`} opciones={opcionesDe(menu)} alCerrar={cerrarMenu} />}
      {pedirClave && (
        <DialogoClave
          titulo={`Corregir la fila ${filas.findIndex((x) => x.id === pedirClave.f.id) + 1}`}
          alCerrar={() => setPedirClave(null)}
          alAceptar={(clave) => {
            if (!pedirClave.alGuardar) return abrir(pedirClave.f, pedirClave.celda, clave);
            setPedirClave(null);
            setCorreccion((x) => x && { ...x, clave });
            guardar(clave);
          }}
        />
      )}
      {anular && <DialogoAnular conClave={finalizado} fila={anular} alCerrar={() => setAnular(null)} alAnular={() => { setAnular(null); setSeleccion(null); }} />}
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
            alCambiar={(v) => poner({ negocioId: empresas.find((n) => empresaDe(ctx.negocios, n.id) === v)?.id ?? null })} alEnter={() => avanzarDesde("empresa")} conError={conError("empresa")} className={campo("empresa")} />
        );
      case "concepto":
        return <CeldaLista etiqueta="Concepto" id={idCampo("concepto")} valor={fila.concepto} opciones={conceptos.map((x) => x.nombre)} alCambiar={cambiarConcepto} alEnter={() => avanzarDesde("concepto")} conError={conError("concepto")} className={campo("concepto")} />;
      case "detalle1":
        return (
          <CeldaLista etiqueta={c.titulo} id={idCampo("detalle1")} valor={concepto && !concepto.detalles.length ? "—" : fila.detalle1} opciones={concepto?.detalles ?? []} deshabilitada={!concepto?.detalles.length}
            alCambiar={(v) => poner({ detalle1: v })} alEnter={() => avanzarDesde("detalle1")} conError={conError("detalle1")} className={campo("detalle1")} />
        );
      case "detalle2":
        return <CeldaLista libre etiqueta={c.titulo} id={idCampo("detalle2")} valor={fila.detalle2} opciones={sugerencias.detalle2} alCambiar={(v) => poner({ detalle2: v.slice(0, 300) })} alEnter={() => avanzarDesde("detalle2")} conError={conError("detalle2")} className={campo("detalle2")} />;
      case "responsable":
        return <CeldaLista libre etiqueta="Responsable" id={idCampo("responsable")} valor={fila.responsable} opciones={sugerencias.responsable} alCambiar={(v) => poner({ responsable: v.slice(0, 80) })} alEnter={() => avanzarDesde("responsable")} conError={conError("responsable")} className={campo("responsable")} />;
      case "comprobante":
        return <input id={idCampo("comprobante")} aria-label="Comprobante" autoComplete="off" maxLength={40} value={fila.comprobante} onChange={(e) => poner({ comprobante: e.target.value })} onKeyDown={teclaGuardar} className={campo("comprobante")} />;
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

}

const botonPie = "flex h-8 items-center gap-1.5 rounded-md px-2 font-medium text-tinta-2 hover:bg-borde/60 disabled:opacity-50";

/** Texto sin tildes ni mayúsculas, para buscar y comparar. */
const llano = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** La fila tiene todas las palabras buscadas, en cualquier columna. Los montos se buscan con o sin comas. */
function contiene(f: FilaHoja, palabras: string[]) {
  const montos = [f.importe, ...Object.values(f.bancos)].filter(Boolean).flatMap((v) => [cifra(v), v.toFixed(2)]);
  const todo = llano([fechaCorta(f.fecha), f.empresa, f.concepto, f.detalle1, f.detalle2, f.responsable, f.comprobante, f.motivo ?? "", ...montos].join(" "));
  return palabras.every((p) => todo.includes(p));
}

const temasAyuda = (mayor: boolean): [string, string][] => [
  ["Registrar", "Llene la fila verde del final. Con Enter pasa a la celda siguiente; con la fila completa, Enter o Guardar la registra."],
  ["Corregir una fila", "Elija la fila y presione Corregir (F2), o doble clic en la celda. Se abre la fila entera: cambie lo que necesite y guarde una sola vez."],
  ["Deshacer una corrección", "Presione Deshacer en el aviso que sale al guardar."],
  ["Eligió una fila sin querer", "Presione Cancelar abajo, o Esc. No cambia nada."],
  ["Anular una fila", "Elija la fila y presione Anular (Supr). Deja de sumar, queda tachada y pide el motivo."],
  ["Anuló por error", "Elija la fila anulada y presione Volver a registrar. Se copia a la fila verde para guardarla otra vez."],
  ["Repetir una fila parecida", "Elija la fila y presione Duplicar. Cambie lo necesario y guarde."],
  ["Buscar", "Ctrl + F, por nombre, comprobante o monto."],
  ["Filtrar", "Clic en el título de la columna, o clic derecho en una celda y Ver solo."],
  ["Más opciones", "Clic derecho en la fila, o los tres puntos junto a su número."],
  ["Mes cerrado", "No se registra. Para corregir o anular pide la contraseña que entrega gerencia."],
  ...(mayor ? [["Ver una empresa", "Elíjala arriba, en Empresa: quedan sus filas y sus bancos."] as [string, string]] : []),
];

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

function Pestana({ href, activa, children }: { href: string; activa: boolean; children: string }) {
  return (
    <Link href={href} aria-current={activa ? "page" : undefined}
      className={cx("shrink-0 rounded-t border border-b-0 px-3 py-1.5 font-semibold transition", activa ? "border-[#b5b5b5] bg-white text-[#1a7f43]" : "border-transparent text-[#444] hover:bg-white/60")}>
      {children}
    </Link>
  );
}
