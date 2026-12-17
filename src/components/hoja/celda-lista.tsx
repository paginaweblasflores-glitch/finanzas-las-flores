"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { cx } from "@/lib/utils";

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\./g, " ").toUpperCase().trim();

interface Props {
  valor: string;
  opciones: string[];
  alCambiar: (valor: string) => void;
  /** Acepta texto que no está en la lista (las opciones son solo sugerencias). */
  libre?: boolean;
  alEnter?: () => void;
  id?: string;
  etiqueta: string;
  deshabilitada?: boolean;
  conError?: boolean;
  className?: string;
}

/**
 * Celda con lista desplegable como la validación de datos de Excel: se escribe para filtrar,
 * se elige con flechas, Enter, Tab o clic. Si no es «libre», solo acepta lo que está en la lista.
 */
export function CeldaLista({ valor, opciones, alCambiar, libre, alEnter, id, etiqueta, deshabilitada, conError, className }: Props) {
  const idLista = useId();
  const [texto, setTexto] = useState<string | null>(null); // null: no se está escribiendo
  const [abierta, setAbierta] = useState(false);
  const [activa, setActiva] = useState(0);
  const [pos, setPos] = useState<{ left: number; ancho: number; top?: number; bottom?: number; alto: number } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const buscado = plano(texto ?? "");
  const visibles = !buscado
    ? opciones
    : [...opciones.filter((o) => plano(o).startsWith(buscado)), ...opciones.filter((o) => !plano(o).startsWith(buscado) && plano(o).includes(buscado))];
  const mostradas = libre ? (buscado ? visibles.slice(0, 8) : []) : visibles;
  const ver = abierta && mostradas.length > 0 && !(libre && mostradas.length === 1 && mostradas[0] === texto);

  useLayoutEffect(() => {
    if (!ver) return;
    const ubicar = () => {
      const r = campo.current?.getBoundingClientRect();
      if (!r) return;
      const abajo = window.innerHeight - r.bottom;
      const arriba = r.top > abajo;
      setPos({
        left: Math.min(r.left, window.innerWidth - 260), ancho: Math.max(r.width, 200), alto: Math.min(300, (arriba ? r.top : abajo) - 12),
        ...(arriba ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }),
      });
    };
    ubicar();
    window.addEventListener("scroll", ubicar, true);
    window.addEventListener("resize", ubicar);
    return () => {
      window.removeEventListener("scroll", ubicar, true);
      window.removeEventListener("resize", ubicar);
    };
  }, [ver]);

  useLayoutEffect(() => {
    if (ver) lista.current?.children[activa]?.scrollIntoView({ block: "nearest" });
  }, [ver, activa]);

  function elegir(o: string) {
    setTexto(null);
    setAbierta(false);
    if (o !== valor) alCambiar(o);
  }

  function cerrar() {
    if (texto !== null) {
      const exacta = opciones.find((o) => plano(o) === buscado);
      if (exacta) elegir(exacta);
      else if (libre) elegir(texto.trim().toUpperCase());
      else if (!buscado) elegir("");
      else if (visibles.length === 1) elegir(visibles[0]);
      else setTexto(null); // lo escrito no está en la lista: vuelve al valor anterior
    }
    setAbierta(false);
  }

  function teclado(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!abierta) return setAbierta(true);
      const n = mostradas.length;
      if (n) setActiva((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (ver && (texto !== null || !valor) && !(libre && texto !== null && activa < 0)) {
        // Elegir con Enter también confirma la celda, como en Excel: sigue a la siguiente
        elegir(mostradas[Math.max(0, activa)]);
        alEnter?.();
      } else {
        cerrar();
        alEnter?.();
      }
    } else if (e.key === "Tab") {
      if (ver && texto && activa >= 0) elegir(mostradas[activa]);
    } else if (e.key === "Escape" && abierta) {
      e.preventDefault();
      e.stopPropagation();
      setTexto(null);
      setAbierta(false);
    }
  }

  return (
    <>
      <input
        ref={campo}
        id={id}
        role="combobox"
        aria-label={etiqueta}
        aria-expanded={ver}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-invalid={conError || undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={deshabilitada}
        value={texto ?? valor}
        onFocus={(e) => { e.target.select(); if (!libre) { setActiva(Math.max(0, opciones.indexOf(valor))); setAbierta(true); } }}
        onClick={() => !libre && setAbierta(true)}
        onChange={(e) => { setTexto(e.target.value); setActiva(libre ? -1 : 0); setAbierta(true); }}
        onBlur={cerrar}
        onKeyDown={teclado}
        className={className}
      />
      {ver && pos && createPortal(
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          aria-label={etiqueta}
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.ancho, maxHeight: pos.alto }}
          className="desplazable fixed z-[70] overflow-y-auto rounded-lg border border-borde-fuerte bg-superficie py-1 text-[13px] uppercase shadow-flotante"
        >
          {mostradas.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={o === valor}
              onMouseDown={(e) => { e.preventDefault(); elegir(o); }}
              onMouseEnter={() => setActiva(i)}
              className={cx("cursor-pointer whitespace-nowrap px-3 py-1.5", i === activa ? "bg-primario text-white" : o === valor ? "font-semibold text-primario" : "text-tinta")}
            >
              {o}
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}
