"use client";

import { useEffect, type RefObject } from "react";

/**
 * Marca la tabla con `data-corrido` mientras está desplazada a la derecha:
 * así las columnas fijas cambian de tono y muestran su borde (ver globals.css).
 * Se marca en el elemento, sin volver a dibujar la tabla.
 */
function vigilar(el: HTMLElement) {
  const revisar = () => el.toggleAttribute("data-corrido", el.scrollLeft > 1);
  revisar();
  el.addEventListener("scroll", revisar, { passive: true });
  return () => el.removeEventListener("scroll", revisar);
}

/** Para un contenedor que ya tiene su propia referencia. */
export function useCorrido(ref: RefObject<HTMLElement | null>) {
  useEffect(() => (ref.current ? vigilar(ref.current) : undefined), [ref]);
}

/** Como `ref` del contenedor que se desplaza: funciona aunque aparezca después (secciones plegables). */
export const marcarCorrido = (el: HTMLElement | null) => (el ? vigilar(el) : undefined);
