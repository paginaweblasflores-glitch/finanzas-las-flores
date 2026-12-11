"use client";

import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cx } from "@/lib/utils";
import { Desplegable } from "@/components/desplegable";

export const TAMANOS = [25, 50, 100, 200, 500] as const;
const POR_DEFECTO = 25;

export interface EstadoPaginacion<T> {
  visibles: T[];
  pagina: number;
  paginas: number;
  porPagina: number;
  total: number;
  irA: (p: number) => void;
  cambiarTamano: (n: number) => void;
}

/**
 * Paginación en el navegador: 25 filas por defecto; vuelve a la página 1 si cambia la lista (filtros).
 * Con alFinal (tablas tipo Excel, lo nuevo abajo) empieza y vuelve a la última página.
 */
export function usePaginacion<T>(items: T[], inicial = POR_DEFECTO, alFinal = false): EstadoPaginacion<T> {
  const inicio = alFinal ? Infinity : 1;
  const [porPagina, setPorPagina] = useState(inicial);
  const [pagina, setPagina] = useState(inicio);
  const [lista, setLista] = useState(items);

  // Nueva lista (otro filtro, otro mes): empezar desde la primera página
  if (lista !== items) {
    setLista(items);
    setPagina(inicio);
  }

  const total = items.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const actual = Math.min(pagina, paginas);

  return {
    visibles: items.slice((actual - 1) * porPagina, actual * porPagina),
    pagina: actual,
    paginas,
    porPagina,
    total,
    irA: (p) => setPagina(Math.min(Math.max(1, p), paginas)),
    cambiarTamano: (n) => {
      setPorPagina(n);
      setPagina(inicio);
    },
  };
}

/** Números de página a mostrar: 1 … 4 5 [6] 7 8 … 26 */
function numeros(pagina: number, paginas: number): (number | "…")[] {
  if (paginas <= 7) return Array.from({ length: paginas }, (_, i) => i + 1);
  const desde = Math.max(2, pagina - 1);
  const hasta = Math.min(paginas - 1, pagina + 1);
  const r: (number | "…")[] = [1];
  if (desde > 2) r.push("…");
  for (let p = desde; p <= hasta; p++) r.push(p);
  if (hasta < paginas - 1) r.push("…");
  r.push(paginas);
  return r;
}

/** Pie de tabla: «Mostrando 1–25 de 650», filas por página y botones de página. */
export function Paginacion<T>({ estado, nombre = "registros" }: { estado: EstadoPaginacion<T>; nombre?: string }) {
  const { pagina, paginas, porPagina, total } = estado;
  const ref = useRef<HTMLElement>(null);
  if (total === 0) return null;
  // Al cambiar de página, volver al inicio de la tarjeta si quedó arriba de la pantalla
  const alInicio = () => {
    const caja = ref.current?.closest("section") ?? ref.current?.parentElement;
    if (caja && caja.getBoundingClientRect().top < 0) caja.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const irA = (p: number) => { estado.irA(p); alInicio(); };
  const cambiarTamano = (n: number) => { estado.cambiarTamano(n); alInicio(); };
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);
  const boton = "grid size-9 place-items-center rounded-lg text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-35";

  return (
    <nav ref={ref} aria-label="Paginación" className="flex flex-wrap items-center justify-between gap-3 border-t border-borde px-5 py-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-tinta-2">
        <span>
          Mostrando <b className="cifra text-tinta">{desde.toLocaleString("es-PE")}–{hasta.toLocaleString("es-PE")}</b> de{" "}
          <b className="cifra text-tinta">{total.toLocaleString("es-PE")}</b> {nombre}
        </span>
        <div className="flex items-center gap-2">
          <span aria-hidden>Filas por página</span>
          <Desplegable
            aria-label="Filas por página"
            valor={String(porPagina)}
            alCambiar={(v) => cambiarTamano(Number(v))}
            opciones={TAMANOS.map((n) => ({ valor: String(n), texto: String(n) }))}
            className="h-9 min-w-[72px] rounded-lg border border-borde-fuerte bg-white pl-2.5 pr-2 text-sm font-semibold text-tinta outline-none focus:border-primario focus:ring-4 focus:ring-primario/15"
          />
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button onClick={() => irA(1)} disabled={pagina === 1} className={cx(boton, "text-tinta-2 hover:bg-fondo")} aria-label="Primera página">
          <ChevronsLeft className="size-4" />
        </button>
        <button onClick={() => irA(pagina - 1)} disabled={pagina === 1} className={cx(boton, "text-tinta-2 hover:bg-fondo")} aria-label="Página anterior">
          <ChevronLeft className="size-4" />
        </button>
        {numeros(pagina, paginas).map((n, i) =>
          n === "…" ? (
            <span key={`p${i}`} className="grid size-9 place-items-center text-tinta-3" aria-hidden>…</span>
          ) : (
            <button
              key={n}
              onClick={() => irA(n)}
              aria-current={n === pagina ? "page" : undefined}
              className={cx(boton, "w-auto min-w-9 px-2", n === pagina ? "bg-primario text-white shadow-tarjeta" : "text-tinta-2 hover:bg-fondo")}
            >
              {n}
            </button>
          ),
        )}
        <button onClick={() => irA(pagina + 1)} disabled={pagina === paginas} className={cx(boton, "text-tinta-2 hover:bg-fondo")} aria-label="Página siguiente">
          <ChevronRight className="size-4" />
        </button>
        <button onClick={() => irA(paginas)} disabled={pagina === paginas} className={cx(boton, "text-tinta-2 hover:bg-fondo")} aria-label="Última página">
          <ChevronsRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}

/**
 * Tabla paginada para páginas del servidor: recibe el encabezado y las filas ya armadas.
 */
export function TablaPaginada({
  encabezado, filas, className, nombre,
}: { encabezado: ReactNode; filas: ReactNode[]; className?: string; nombre?: string }) {
  const p = usePaginacion(filas);
  return (
    <div>
      <div className="desplazable overflow-x-auto">
        <table className={className}>
          <thead>{encabezado}</thead>
          <tbody>{p.visibles}</tbody>
        </table>
      </div>
      <Paginacion estado={p} nombre={nombre} />
    </div>
  );
}
