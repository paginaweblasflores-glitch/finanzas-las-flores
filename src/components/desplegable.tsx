"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cx } from "@/lib/utils";

export interface OpcionDesplegable {
  valor: string;
  texto: string;
  /** Título del grupo al que pertenece (se muestra una vez, arriba del primero). */
  grupo?: string;
  deshabilitada?: boolean;
}

interface Props {
  opciones: OpcionDesplegable[];
  /** Controlado: valor actual. Si se omite, usa `valorInicial` y guarda el estado él mismo. */
  valor?: string;
  valorInicial?: string;
  alCambiar?: (valor: string) => void;
  /** Texto cuando no hay nada elegido (no aparece dentro de la lista). */
  marcador?: string;
  /** Para formularios: envía el valor con este nombre. */
  name?: string;
  id?: string;
  "aria-label"?: string;
  disabled?: boolean;
  /** Clases del campo cerrado (alto, borde, ancho…), las mismas que tenía el select. */
  className?: string;
}

/**
 * Desplegable propio en lugar del <select> nativo: la lista abierta tiene esquinas redondeadas
 * y sombra como el resto del sistema. Se maneja con teclado (flechas, Enter, Esc, letras) y con lector de pantalla.
 */
export function Desplegable({
  opciones, valor, valorInicial = "", alCambiar, marcador = "Elige…", name, id, disabled, className, ...resto
}: Props) {
  const idPropio = useId();
  const idLista = `${idPropio}-lista`;
  const [interno, setInterno] = useState(valorInicial);
  const actual = valor ?? interno;
  const elegida = opciones.find((o) => o.valor === actual);

  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);
  const [pos, setPos] = useState<{ top: number; left: number; ancho: number; arriba: boolean; alto: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const busqueda = useRef({ texto: "", hora: 0 });

  const habilitadas = opciones.map((o, i) => (o.deshabilitada ? -1 : i)).filter((i) => i >= 0);

  function elegir(i: number) {
    const o = opciones[i];
    if (!o || o.deshabilitada) return;
    if (valor === undefined) setInterno(o.valor);
    if (o.valor !== actual) alCambiar?.(o.valor);
    setAbierto(false);
    boton.current?.focus();
  }

  function abrir() {
    if (disabled) return;
    const i = opciones.findIndex((o) => o.valor === actual);
    setActiva(i >= 0 ? i : (habilitadas[0] ?? -1));
    setAbierto(true);
  }

  // Ubicación de la lista: debajo del campo, o arriba si no hay espacio
  useLayoutEffect(() => {
    if (!abierto) return;
    function ubicar() {
      const r = boton.current?.getBoundingClientRect();
      if (!r) return;
      const altoDeseado = Math.min(320, opciones.length * 40 + 12);
      const abajo = window.innerHeight - r.bottom - 8;
      const arriba = abajo < Math.min(altoDeseado, 200) && r.top > abajo;
      setPos({
        top: arriba ? r.top - 6 : r.bottom + 6,
        left: r.left,
        ancho: r.width,
        arriba,
        alto: Math.max(120, Math.min(altoDeseado, (arriba ? r.top : abajo) - 8)),
      });
    }
    ubicar();
    window.addEventListener("resize", ubicar);
    window.addEventListener("scroll", ubicar, true);
    return () => {
      window.removeEventListener("resize", ubicar);
      window.removeEventListener("scroll", ubicar, true);
    };
  }, [abierto, opciones.length]);

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!boton.current?.contains(t) && !lista.current?.contains(t)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  // La opción activa siempre a la vista
  useEffect(() => {
    if (abierto && activa >= 0) lista.current?.querySelector(`[data-i="${activa}"]`)?.scrollIntoView({ block: "nearest" });
  }, [abierto, activa]);

  function mover(paso: number) {
    if (!habilitadas.length) return;
    const pos = habilitadas.indexOf(activa);
    const siguiente = pos < 0 ? (paso > 0 ? 0 : habilitadas.length - 1) : Math.min(habilitadas.length - 1, Math.max(0, pos + paso));
    setActiva(habilitadas[siguiente]);
  }

  function teclado(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!abierto) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        abrir();
      }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); mover(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); mover(-1); }
    else if (e.key === "Home") { e.preventDefault(); setActiva(habilitadas[0] ?? -1); }
    else if (e.key === "End") { e.preventDefault(); setActiva(habilitadas[habilitadas.length - 1] ?? -1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(activa); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setAbierto(false); }
    else if (e.key === "Tab") setAbierto(false);
    else if (e.key.length === 1) {
      // Escribir las primeras letras salta a la opción
      const ahora = Date.now();
      const b = busqueda.current;
      b.texto = (ahora - b.hora > 700 ? "" : b.texto) + e.key.toLowerCase();
      b.hora = ahora;
      const i = opciones.findIndex((o) => !o.deshabilitada && o.texto.toLowerCase().startsWith(b.texto));
      if (i >= 0) setActiva(i);
    }
  }

  return (
    <>
      <button
        ref={boton}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? idLista : undefined}
        aria-activedescendant={abierto && activa >= 0 ? `${idPropio}-${activa}` : undefined}
        aria-label={resto["aria-label"]}
        disabled={disabled}
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        onKeyDown={teclado}
        className={cx(
          "desplegable flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed",
          abierto && "border-primario ring-4 ring-primario/15",
          className,
        )}
      >
        <span className={cx("min-w-0 truncate", !elegida && "text-tinta-3")}>{elegida?.texto ?? marcador}</span>
        <ChevronDown className={cx("size-4 shrink-0 text-tinta-3 transition", abierto && "rotate-180")} aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={actual} />}

      {abierto && pos &&
        createPortal(
          <ul
            ref={lista}
            id={idLista}
            role="listbox"
            aria-label={resto["aria-label"]}
            style={{
              position: "fixed",
              left: pos.left,
              minWidth: pos.ancho,
              maxWidth: Math.max(pos.ancho, 360),
              maxHeight: pos.alto,
              ...(pos.arriba ? { bottom: window.innerHeight - pos.top } : { top: pos.top }),
            }}
            className="desplazable z-[60] overflow-y-auto rounded-xl border border-borde bg-superficie p-1.5 text-sm text-tinta shadow-flotante animar-aparecer"
          >
            {opciones.length === 0 && <li className="px-3 py-2 text-tinta-3">Sin opciones</li>}
            {opciones.map((o, i) => {
              const titulo = o.grupo && o.grupo !== opciones[i - 1]?.grupo;
              const marcada = o.valor === actual;
              return (
                <li key={`${o.grupo ?? ""}-${o.valor}`} role="presentation">
                  {titulo && (
                    <p className={cx("px-3 pb-1 text-[12px] font-semibold uppercase tracking-wide text-tinta-3", i > 0 ? "mt-1.5 border-t border-borde pt-2.5" : "pt-1.5")}>
                      {o.grupo}
                    </p>
                  )}
                  <div
                    id={`${idPropio}-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={marcada}
                    aria-disabled={o.deshabilitada || undefined}
                    onMouseEnter={() => !o.deshabilitada && setActiva(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => elegir(i)}
                    className={cx(
                      "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2",
                      o.deshabilitada && "cursor-not-allowed text-tinta-3 opacity-60",
                      !o.deshabilitada && activa === i && "bg-primario-suave text-tinta",
                      marcada && "font-semibold text-primario",
                    )}
                  >
                    <span className="min-w-0">{o.texto}</span>
                    {marcada && <Check className="size-4 shrink-0" aria-hidden />}
                  </div>
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}
