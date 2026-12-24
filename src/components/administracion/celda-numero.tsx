"use client";

import { useEffect, useRef, useState, useTransition, type RefObject } from "react";
import { avisar } from "@/components/avisos";
import { DialogoClave } from "@/components/hoja/dialogo-clave";
import type { ResultadoAccion } from "@/lib/tipos";
import { cx, monto } from "@/lib/utils";
import { conBarra, marcarEscritura } from "./barra-guardar";

/** Texto del número tal como se muestra en la celda (vacío si es cero o no hay). */
export const textoNumero = (v: number | null | undefined, decimales = 2) =>
  v === null || v === undefined || v === 0 ? "" : decimales === 2 ? monto(v) : new Intl.NumberFormat("es-PE", { maximumFractionDigits: decimales }).format(v);

/**
 * Celda de un mes cerrado: se corrige con doble clic y la clave de corrección, una celda a la vez.
 * Al guardar (o al salir sin cambios) la celda vuelve a cerrarse.
 */
export function useClaveCelda(activa: boolean, ref: RefObject<HTMLElement | null>) {
  const [clave, setClave] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  useEffect(() => {
    if (clave === null) return;
    const el = ref.current;
    el?.focus();
    if (el instanceof HTMLInputElement) el.select();
  }, [clave, ref]);
  return {
    clave: clave ?? undefined,
    bloqueada: activa && clave === null,
    // El doble clic deja texto seleccionado: se limpia para que el modal se vea limpio
    pedir: () => { if (activa && clave === null) { window.getSelection()?.removeAllRanges(); setPidiendo(true); } },
    soltar: () => setClave(null),
    dialogo: pidiendo ? <DialogoClave alCerrar={() => setPidiendo(false)} alAceptar={(c) => { setPidiendo(false); setClave(c); }} /> : null,
  };
}

/**
 * Celda de la hoja que se escribe como en Excel: al salir de ella (Tab, Enter o clic afuera) se guarda.
 * Enter baja a la celda de abajo de la misma columna. Si no se puede guardar, vuelve al valor anterior y avisa.
 */
export function CeldaNumero({ id, abajo, valor, decimales = 2, guardar, deshabilitada, conClave = false, etiqueta, className }: {
  id: string;
  /** id de la celda de abajo, para Enter. */
  abajo?: string;
  valor: number | null;
  decimales?: number;
  guardar: (texto: string, clave?: string) => Promise<ResultadoAccion>;
  deshabilitada?: boolean;
  /** Mes cerrado: cada corrección pide la clave. */
  conClave?: boolean;
  etiqueta: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const c = useClaveCelda(conClave, ref);
  // Al entrar a la celda se selecciona todo lo escrito, después de cambiar al número sin comas
  const seleccionar = useRef(false);
  useEffect(() => {
    if (texto !== null && seleccionar.current) { seleccionar.current = false; ref.current?.select(); }
  }, [texto]);
  const cancelada = useRef(false);
  const mostrado = texto ?? textoNumero(valor, decimales);

  function salir() {
    marcarEscritura(false);
    // Esc: se descarta lo escrito
    if (cancelada.current) { cancelada.current = false; setTexto(null); return c.soltar(); }
    if (texto === null) return c.soltar();
    const antes = textoNumero(valor, decimales).replace(/,/g, "");
    if (texto.trim() === antes) { setTexto(null); return c.soltar(); }
    const clave = c.clave;
    iniciar(async () => {
      const r = await conBarra(guardar(texto.trim(), clave), () => guardar(antes, clave));
      if (!r.ok) avisar(r.error, "error");
      setTexto(null);
      c.soltar();
    });
  }

  return (
    <>
      <input
        ref={ref}
        id={id}
        aria-label={etiqueta}
        inputMode="decimal"
        autoComplete="off"
        disabled={deshabilitada}
        readOnly={c.bloqueada}
        // Mes cerrado: un clic no hace nada (ni selecciona); solo el doble clic pide la clave
        tabIndex={c.bloqueada ? -1 : undefined}
        onMouseDown={(e) => { if (c.bloqueada) e.preventDefault(); }}
        value={mostrado}
        onDoubleClick={c.pedir}
        onFocus={(e) => {
          if (c.bloqueada) return;
          seleccionar.current = true;
          setTexto(textoNumero(valor, decimales).replace(/,/g, ""));
          e.target.select();
        }}
        onChange={(e) => {
          setTexto(e.target.value);
          marcarEscritura(e.target.value.trim() !== textoNumero(valor, decimales).replace(/,/g, ""));
        }}
        onBlur={salir}
        onKeyDown={(e) => {
          if (c.bloqueada) return;
          if (e.key === "Escape") { cancelada.current = true; (e.target as HTMLInputElement).blur(); }
          if (e.key === "Enter") {
            e.preventDefault();
            // En un mes cerrado no se salta a la celda de abajo: esa pide su propia clave
            const siguiente = abajo && !conClave ? document.getElementById(abajo) : null;
            if (siguiente) siguiente.focus();
            else (e.target as HTMLInputElement).blur();
          }
        }}
        className={cx(
          "cifra h-full w-full scroll-mb-16 bg-transparent px-1.5 text-right outline-none disabled:cursor-not-allowed disabled:bg-black/[0.03]",
          c.bloqueada ? "cursor-default select-none caret-transparent" : "focus:bg-white focus:shadow-[inset_0_0_0_2px_#1a7f43]",
          guardando && "text-tinta-3",
          className,
        )}
      />
      {c.dialogo}
    </>
  );
}
