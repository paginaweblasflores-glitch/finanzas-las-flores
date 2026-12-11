"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, Plus, Search, X } from "lucide-react";
import { claseBoton } from "@/components/ui";
import type { TipoMovimiento } from "@/lib/tipos";
import { cx } from "@/lib/utils";
import { FormularioMovimiento, type ContextoFormulario } from "./formulario-movimiento";
import { Desplegable } from "@/components/desplegable";

export function BotonNuevoMovimiento({
  ctx, texto = "Nuevo movimiento", tipo, className, children,
}: { ctx: ContextoFormulario; texto?: string; tipo?: TipoMovimiento; className?: string; children?: React.ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button onClick={() => setAbierto(true)} className={className ?? claseBoton("primario")}>
        {children ?? (
          <>
            <Plus className="size-4" aria-hidden />
            {texto}
          </>
        )}
      </button>
      {abierto && <FormularioMovimiento ctx={ctx} tipoInicial={tipo} onCerrar={() => setAbierto(false)} />}
    </>
  );
}

interface Opcion {
  valor: string;
  texto: string;
}

/** Filtros en una sola fila; cambian la URL para que se puedan compartir y recargar. */
export function FiltrosMovimientos({
  cuentas, categorias, tipos, mostrarCuenta = true,
}: { cuentas: Opcion[]; categorias: Opcion[]; tipos: Opcion[]; mostrarCuenta?: boolean }) {
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const [cargando, iniciar] = useTransition();
  const [texto, setTexto] = useState(params.get("q") ?? "");

  function poner(clave: string, valor: string) {
    const p = new URLSearchParams(params.toString());
    if (valor) p.set(clave, valor);
    else p.delete(clave);
    iniciar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
  }

  // Si la cuenta se elige con pestañas (fuera de estos filtros), «Limpiar» la conserva
  const fijos = mostrarCuenta ? ["periodo", "caja"] : ["periodo", "caja", "cuenta"];
  const hayFiltros = ["tipo", "categoria", "q", ...(mostrarCuenta ? ["cuenta"] : [])].some((k) => params.get(k));
  const select = "h-10 rounded-xl border border-borde-fuerte bg-white pl-3 pr-2.5 text-sm text-tinta outline-none focus:border-primario focus:ring-4 focus:ring-primario/15";

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-borde px-5 py-3">
      <form
        className="relative min-w-[200px] flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          poner("q", texto.trim());
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-tinta-3" aria-hidden />
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => texto.trim() !== (params.get("q") ?? "") && poner("q", texto.trim())}
          placeholder="Buscar descripción, responsable o comprobante"
          aria-label="Buscar"
          className="h-10 w-full rounded-xl border border-borde-fuerte bg-white pl-9 pr-3 text-sm outline-none focus:border-primario focus:ring-4 focus:ring-primario/15"
        />
      </form>
      <Desplegable aria-label="Tipo" valor={params.get("tipo") ?? ""} alCambiar={(v) => poner("tipo", v)} className={cx(select, "min-w-[170px]")}
        opciones={[{ valor: "", texto: "Todos los tipos" }, ...tipos]} />
      <Desplegable aria-label="Concepto" valor={params.get("categoria") ?? ""} alCambiar={(v) => poner("categoria", v)} className={cx(select, "w-[200px]")}
        opciones={[{ valor: "", texto: "Todos los conceptos" }, ...categorias]} />
      {mostrarCuenta && (
        <Desplegable aria-label="Cuenta" valor={params.get("cuenta") ?? ""} alCambiar={(v) => poner("cuenta", v)} className={cx(select, "w-[220px]")}
          opciones={[{ valor: "", texto: "Todas las cuentas" }, ...cuentas]} />
      )}
      {hayFiltros && (
        <button
          onClick={() => {
            setTexto("");
            const p = new URLSearchParams();
            for (const k of fijos) if (params.get(k)) p.set(k, params.get(k)!);
            iniciar(() => router.replace(`${ruta}?${p.toString()}`, { scroll: false }));
          }}
          className="flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-tinta-2 hover:bg-fondo"
        >
          <X className="size-4" /> Limpiar
        </button>
      )}
      {cargando && <LoaderCircle className="size-4 animate-spin text-tinta-3" aria-label="Actualizando" />}
    </div>
  );
}
