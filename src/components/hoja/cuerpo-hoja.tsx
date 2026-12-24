"use client";

import { memo, useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { Clock, EllipsisVertical } from "lucide-react";
import { FLUJO_MENOR, INGRESA_FLUJO_MAYOR, sinPuntos, type FilaHoja } from "@/lib/hojas";
import { PuntoMarca } from "@/components/punto-marca";
import { cx, monto } from "@/lib/utils";
import type { Columna } from "./hoja";

/** Alto de cada fila, en píxeles. */
export const ALTO = 30;

export const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
export const cifra = (v: number) => (v < 0 ? `-${monto(-v)}` : monto(v));

interface Props {
  /** Contenedor que se desplaza. */
  caja: RefObject<HTMLDivElement | null>;
  filas: { f: FilaHoja; n: number }[];
  columnas: Columna[];
  estilos: (CSSProperties | undefined)[];
  mayor: boolean;
  /** Alto visible para las filas; null mientras no se mide (primera carga). */
  alto: number | null;
  seleccion: number | null;
  /** Fila que se está corrigiendo, en su mismo lugar. */
  correccion: { id: number; celda: (c: Columna) => ReactNode } | null;
  nueva: number | null;
  alElegir: (id: number) => void;
  /** Doble clic en una celda. */
  alCorregir: (f: FilaHoja, celda: string) => void;
  /** Tres puntos o clic derecho: opciones de la fila. */
  alMenu: (f: FilaHoja, n: number, celda: string, x: number, y: number) => void;
  vacio: string;
}

/**
 * Filas de la hoja. Lleva su propia posición: al desplazarse se actualizan solo estas filas,
 * no los encabezados, los filtros ni la fila de registro.
 */
export const CuerpoHoja = memo(function CuerpoHoja({ caja, filas, columnas, estilos, mayor, alto, seleccion, correccion, nueva, alElegir, alCorregir, alMenu, vacio }: Props) {
  const [arriba, setArriba] = useState<number | null>(null);

  // Abre al final, donde está la fila de registro, como cuando se deja el Excel
  const medido = alto !== null;
  useLayoutEffect(() => {
    const el = caja.current;
    if (!el || !medido) return;
    el.scrollTop = el.scrollHeight;
    setArriba(el.scrollTop);
    // En el mismo cuadro en que se mueve la barra: las filas nunca se quedan atrás
    const alMover = () => flushSync(() => setArriba(el.scrollTop));
    el.addEventListener("scroll", alMover, { passive: true });
    return () => el.removeEventListener("scroll", alMover);
  }, [caja, medido]);

  // Al filtrar cambia el largo de la hoja y el navegador puede correr la barra: se sigue sin esperar al aviso
  useLayoutEffect(() => {
    if (medido && caja.current) setArriba(caja.current.scrollTop);
  }, [caja, medido, filas]);

  if (!filas.length && !vacio) return <tbody />;
  if (!filas.length) return <tbody><tr><td colSpan={columnas.length + 1} className="px-5 py-10 normal-case text-tinta-3">{vacio}</td></tr></tbody>;

  const cuantas = alto === null ? 30 : Math.ceil(alto / ALTO) + 1;
  const tope = Math.max(0, filas.length * ALTO - (alto ?? cuantas * ALTO));
  const y = Math.min(arriba ?? tope, tope);
  const desde = Math.floor(y / ALTO);
  const corrida = y - desde * ALTO;
  const dibujadas = Math.min(cuantas, filas.length - desde);
  // Lo que sobra arriba y abajo se recorta, para que no asome detrás del encabezado ni de la fila de registro
  const sobra = alto === null ? 0 : Math.max(0, dibujadas * ALTO - corrida - alto);

  return (
    <tbody className="touch-manipulation" style={{ transform: `translateY(${-corrida}px)`, clipPath: `inset(${corrida}px 0 ${sobra}px)` }}>
      {filas.slice(desde, desde + cuantas).map(({ f, n }, i) => (
        // La clave gira con la posición: las filas que salen por un lado se reutilizan por el otro.
        // La que se corrige tiene clave propia: no pierde el cursor aunque cambie el alto de la hoja
        <Fila key={f.id === correccion?.id ? "correccion" : (desde + i) % cuantas} f={f} n={n} columnas={columnas} estilos={estilos} mayor={mayor}
          marcada={f.id === seleccion} celda={f.id === correccion?.id ? correccion.celda : undefined} alCorregir={alCorregir} alMenu={alMenu}
          fondo={f.id === correccion?.id ? "bg-[#fff4d6]" : f.id === seleccion ? "bg-[#cfe8eb]" : f.id === nueva ? "bg-[#e3f6e8]" : "bg-white"} alElegir={alElegir} />
      ))}
    </tbody>
  );
});

/** Tapa la junta entre columnas fijas, por donde asomaba el texto que pasa por detrás. */
const JUNTA = "shadow-[-1px_0_0_#d4d4d4]";
const td = "h-[30px] overflow-hidden text-ellipsis whitespace-nowrap border-b border-r border-[#d4d4d4] px-1.5";

const Fila = memo(function Fila({ f, n, columnas, estilos, mayor, marcada, fondo, celda, alElegir, alCorregir, alMenu }: {
  f: FilaHoja; n: number; columnas: Columna[]; estilos: (CSSProperties | undefined)[]; mayor: boolean; marcada: boolean; fondo: string;
  celda?: (c: Columna) => ReactNode; alElegir: (id: number) => void; alCorregir: (f: FilaHoja, celda: string) => void; alMenu: Props["alMenu"];
}) {
  const fuera = f.anulado || f.estado === "rechazado";
  return (
    <tr data-fila={f.id} aria-rowindex={n} aria-selected={marcada} onClick={() => alElegir(f.id)} className="group/fila cursor-default"
      onContextMenu={(e) => {
        if (celda) return; // en corrección, el menú normal del navegador (pegar, copiar)
        e.preventDefault();
        const i = (e.target as HTMLElement).closest("td")?.cellIndex ?? 0;
        alMenu(f, n, columnas[i - 1]?.clave ?? "concepto", e.clientX, e.clientY);
      }}>
      <td className={cx("sticky left-0 z-[3] h-[30px] border-b border-r border-[#d4d4d4] bg-[#f0f0f0] p-0 text-center text-[11px] text-[#555]", JUNTA)}>
        <span className={cx("flex size-full", marcada && "bg-primario font-semibold text-white")}>
        <button type="button" aria-label={`Elegir fila ${n}`} aria-pressed={marcada} onClick={(e) => { e.stopPropagation(); alElegir(f.id); }}
          onKeyDown={(e) => { if (e.key === "F2") { e.stopPropagation(); alCorregir(f, "importe"); } }} className="min-w-0 flex-1 pl-1">{n}</button>
        <button type="button" aria-label={`Opciones de la fila ${n}`} title="Opciones" aria-haspopup="menu"
          onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); alMenu(f, n, "concepto", r.right + 4, r.top); }}
          className={cx("grid w-5 shrink-0 place-items-center rounded-sm", marcada ? "hover:bg-white/25" : "opacity-0 hover:bg-black/10 focus-visible:opacity-100 group-hover/fila:opacity-100")}>
          <EllipsisVertical className="size-3.5" aria-hidden />
        </button>
        </span>
      </td>
      {columnas.map((c, i) => celda && seEscribe(c) ? (
        <td key={c.clave} style={estilos[i]} className={cx("h-[30px] border-b border-r border-[#d4d4d4] p-0", estilos[i] && JUNTA, estilos[i] && !estilos[i + 1] && "fija-fin", fondo)}>{celda(c)}</td>
      ) : (
        <td key={c.clave} style={estilos[i]} onDoubleClick={() => alCorregir(f, c.clave)} className={cx(td, estilos[i] && JUNTA, estilos[i] && !estilos[i + 1] && "fija-fin", fondo, fuera && "text-tinta-3 line-through", claseCelda(c, f, mayor, fuera))}
          // El texto completo se muestra al pasar el mouse solo si no entra en la celda
          onMouseMove={(e) => { const t = e.currentTarget; t.title = c.texto && t.scrollWidth > t.clientWidth ? f[c.texto].toUpperCase() : ""; }}>
          {c.clave === "concepto" && !fuera && <PuntoMarca nombre={f.concepto} />}{contenidoCelda(c, f)}
          {c.clave === "concepto" && f.estado === "pendiente" && !f.anulado && <span title="Por confirmar: todavía no suma al saldo" className="ml-1 inline-block align-[-2px]"><Clock className="size-3.5" aria-label="Por confirmar" /></span>}
          {c.clave === "detalle2" && f.anulado && <span className="ml-1 inline-block text-[10.5px] font-semibold text-peligro no-underline">ANULADO: {f.motivo}</span>}
          {c.clave === "detalle2" && f.estado === "rechazado" && !f.anulado && <span className="ml-1 text-[10.5px] font-semibold text-peligro">RECHAZADO{f.motivo ? `: ${f.motivo}` : ""}</span>}
        </td>
      ))}
    </tr>
  );
});

/** Las columnas de saldo se calculan solas. */
export const seEscribe = (c: Columna) => c.tipo === "texto" || c.tipo === "importe" || c.tipo === "banco";

/** Colores con los que el Excel marca cada celda. */
function claseCelda(c: Columna, f: FilaHoja, mayor: boolean, fuera: boolean): string {
  if (c.clave === "concepto") {
    if (fuera) return "";
    if (!mayor) return sinPuntos(f.concepto) === INGRESA_FLUJO_MAYOR ? "!bg-[#d3f0dc] font-semibold text-[#0b5a2c]" : "";
    if (f.concepto === "Ventas") return "!bg-[#d3f0dc] font-semibold text-[#0b5a2c]";
    return sinPuntos(f.concepto) === FLUJO_MENOR ? "!bg-[#ffe9a8] font-semibold text-[#5c4300]" : "";
  }
  if (c.tipo === "importe") return cx("cifra text-right", !fuera && f.importe < 0 && (mayor ? "!bg-[#ffc7ce] text-[#9c0006]" : "font-medium text-[#c00000]"));
  if (c.tipo === "saldo") return cx("cifra text-right font-semibold", f.saldo < 0 && "!bg-[#ffc7ce] text-[#9c0006]");
  if (c.tipo === "banco") return cx("cifra text-right", !fuera && (f.bancos[c.clave] ?? 0) < 0 && "text-[#c00000]");
  if (c.tipo === "saldo-banco") return cx("cifra !bg-[#f3f8d6] text-right font-semibold", f.saldos[c.indice!] < 0 && "text-[#9c0006]");
  if (c.tipo === "general") return "cifra !bg-[#e4f0f1] text-right font-bold";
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
