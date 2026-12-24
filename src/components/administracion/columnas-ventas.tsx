"use client";

import { Check, EllipsisVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { crearPunto, quitarPunto, renombrarPunto } from "@/app/(app)/administracion/actions";
import { createPortal } from "react-dom";
import { avisar } from "@/components/avisos";
import { DialogoConfirmar } from "@/components/dialogo-confirmar";
import type { PuntoVenta } from "@/lib/administracion";
import { cx } from "@/lib/utils";

/** Cierra al hacer clic afuera o con Escape. */
function useCerrarAfuera(abierto: boolean, cerrar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const clic = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) cerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", tecla); };
  }, [abierto, cerrar]);
  return ref;
}

/** Nombre de la columna escrito en el mismo encabezado. Enter guarda, Escape cancela. */
function EditorNombre({ inicial, guardar, cancelar }: { inicial: string; guardar: (nombre: string) => Promise<boolean>; cancelar: () => void }) {
  const [texto, setTexto] = useState(inicial);
  const [ocupado, iniciar] = useTransition();
  const enviar = () => {
    const t = texto.trim();
    if (!t || t === inicial) return cancelar();
    iniciar(async () => { if (await guardar(t)) cancelar(); });
  };
  return (
    <form className="flex h-full items-center gap-0.5 px-1" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <input autoFocus value={texto} maxLength={40} disabled={ocupado} aria-label="Nombre del punto de venta"
        onChange={(e) => setTexto(e.target.value.toUpperCase())}
        onKeyDown={(e) => { if (e.key === "Escape") cancelar(); }}
        className="h-7 min-w-0 flex-1 rounded border border-white/70 bg-white px-1.5 text-center text-[12.5px] font-bold uppercase text-[#1b1b1b] outline-none focus:ring-2 focus:ring-[#1a7f43]" />
      <button type="submit" disabled={ocupado} aria-label="Guardar nombre" className="grid size-6 shrink-0 place-items-center rounded text-white hover:bg-white/20"><Check className="size-3.5" /></button>
      <button type="button" onClick={cancelar} aria-label="Cancelar" className="grid size-6 shrink-0 place-items-center rounded text-white/80 hover:bg-white/20"><X className="size-3.5" /></button>
    </form>
  );
}

const resultado = (r: { ok: true } | { ok: false; error: string }) => { if (!r.ok) avisar(r.error, "error"); return r.ok; };

/** Encabezado de una columna con su menú discreto (aparece al pasar el mouse): cambiar nombre o quitar. */
export function EncabezadoPunto({ punto, gestiona }: { punto: PuntoVenta; gestiona: boolean }) {
  const [menu, setMenu] = useState(false);
  const [editando, setEditando] = useState(false);
  const [quitar, setQuitar] = useState(false);
  const [, iniciar] = useTransition();
  const ref = useCerrarAfuera(menu, () => setMenu(false));

  if (editando) return <EditorNombre inicial={punto.nombre} guardar={async (n) => resultado(await renombrarPunto(punto.id, n))} cancelar={() => setEditando(false)} />;
  return (
    <div ref={ref} className="group/col relative flex h-full items-center justify-center px-1.5">
      <span className="truncate" title={punto.nombre}>{punto.nombre}</span>
      {gestiona && (
        <>
          <NuevoPunto antesDe={punto.id} />
          <button type="button" onClick={() => setMenu(!menu)} aria-label={`Opciones de la columna ${punto.nombre}`} aria-expanded={menu}
            className={cx("absolute right-0.5 grid size-6 place-items-center rounded bg-[#0d3b42] text-white/80 shadow-[-6px_0_6px_#0d3b42] transition hover:bg-[#17616b] hover:text-white focus-visible:opacity-100",
              menu ? "opacity-100" : "opacity-0 group-hover/col:opacity-100")}>
            <EllipsisVertical className="size-3.5" aria-hidden />
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-lg border border-borde-fuerte bg-white py-1 text-left text-[13px] font-medium normal-case text-tinta shadow-flotante animar-aparecer">
              <button type="button" role="menuitem" onClick={() => { setMenu(false); setEditando(true); }} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-fondo">
                <Pencil className="size-3.5 text-tinta-3" aria-hidden /> Cambiar nombre
              </button>
              <button type="button" role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-peligro hover:bg-peligro-suave"
                onClick={() => {
                  setMenu(false);
                  setQuitar(true);
                }}>
                <Trash2 className="size-3.5" aria-hidden /> Quitar columna
              </button>
            </div>
          )}
          {quitar && createPortal(
            <DialogoConfirmar titulo={`Quitar la columna ${punto.nombre}`} detalle="Sus ventas pasadas se conservan." accion="Quitar" alCerrar={() => setQuitar(false)}
              alAceptar={() => { setQuitar(false); iniciar(async () => { resultado(await quitarPunto(punto.id)); }); }} />, document.body)}
        </>
      )}
    </div>
  );
}

/**
 * «+» pequeño sobre la línea entre dos columnas (aparece al pasar el mouse por el encabezado):
 * crea una columna en ese lugar. `antesDe`: la columna que queda a su derecha; sin ella, al final.
 */
export function NuevoPunto({ antesDe }: { antesDe?: number }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useCerrarAfuera(abierto, () => setAbierto(false));
  return (
    <div ref={ref} className="absolute -left-2.5 top-0 z-20 -translate-y-1/2 normal-case">
      <button type="button" onClick={() => setAbierto(!abierto)} aria-label="Agregar punto de venta aquí" title="Agregar columna"
        className={cx("grid size-5 place-items-center rounded-full border border-[#1a7f43]/50 bg-white text-[#1a7f43] shadow-sm transition hover:scale-110 hover:border-[#1a7f43] hover:bg-[#eaf5ee]",
          abierto ? "opacity-100" : "opacity-0 group-hover/col:opacity-100 focus-visible:opacity-100")}>
        <Plus className="size-3" strokeWidth={2.5} aria-hidden />
      </button>
      {abierto && (
        <div className={cx("absolute top-full mt-1.5 w-64 rounded-lg border border-borde-fuerte bg-[#0d3b42] p-1 shadow-flotante animar-aparecer", antesDe ? "left-0" : "right-0")}>
          <EditorNombre inicial="" guardar={async (n) => resultado(await crearPunto(n, antesDe))} cancelar={() => setAbierto(false)} />
        </div>
      )}
    </div>
  );
}
