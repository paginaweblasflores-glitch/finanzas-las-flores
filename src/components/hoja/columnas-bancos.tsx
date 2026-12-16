"use client";

import { Check, EllipsisVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { crearColumna, quitarColumna, renombrarColumna } from "@/app/(app)/flujo-mayor/columnas";
import { avisar } from "@/components/avisos";
import type { BloqueBanco } from "@/lib/hojas";
import type { Negocio } from "@/lib/tipos";
import { cx } from "@/lib/utils";

/**
 * Recuadro flotante sobre toda la hoja (fuera de la tabla, para que ninguna fila lo tape), debajo del botón que lo abre.
 * Se cierra al hacer clic afuera, con Escape o al desplazar la hoja.
 */
type Posicion = { top: number; left: number };
const posicionDe = (el: HTMLElement | null, ancho: number): Posicion | null => {
  const r = el?.getBoundingClientRect();
  return r ? { top: r.bottom + 6, left: Math.max(8, Math.min(r.right - ancho, window.innerWidth - ancho - 8)) } : null;
};

function Flotante({ ancla, pos, ancho, cerrar, children }: { ancla: RefObject<HTMLElement | null>; pos: Posicion; ancho: number; cerrar: () => void; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const clic = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node) && !ancla.current?.contains(e.target as Node)) cerrar(); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    // Si la hoja se desplaza y el botón se mueve, el recuadro ya no estaría en su lugar
    const inicio = ancla.current?.getBoundingClientRect();
    const desplazar = () => {
      const r = ancla.current?.getBoundingClientRect();
      if (r && inicio && (Math.abs(r.left - inicio.left) > 4 || Math.abs(r.top - inicio.top) > 4)) cerrar();
    };
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", tecla);
    document.addEventListener("scroll", desplazar, true);
    return () => { document.removeEventListener("mousedown", clic); document.removeEventListener("keydown", tecla); document.removeEventListener("scroll", desplazar, true); };
  }, [ancla, cerrar]);
  return createPortal(
    <div ref={caja} style={{ position: "fixed", top: pos.top, left: pos.left, width: ancho }}
      className="z-[60] rounded-lg border border-borde-fuerte bg-white text-left text-[13px] font-medium normal-case tracking-normal text-tinta shadow-flotante animar-aparecer">
      {children}
    </div>,
    document.body,
  );
}

const resultado = (r: { ok: true } | { ok: false; error: string }) => { if (!r.ok) avisar(r.error, "error"); return r.ok; };
const campo = "h-8 w-full rounded-md border border-borde-fuerte bg-white px-2 text-[13px] text-tinta outline-none focus:border-[#1a7f43] focus:ring-2 focus:ring-[#1a7f43]/25";

/** Recuadro de la cuenta nueva: nombre, moneda, empresa y saldo inicial. */
function FormularioNueva({ despues, negocios, cerrar }: { despues: number; negocios: Negocio[]; cerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [moneda, setMoneda] = useState<"PEN" | "USD">("PEN");
  const [negocioId, setNegocioId] = useState(negocios[0]?.id ?? 0);
  const [saldo, setSaldo] = useState("");
  const [ocupado, iniciar] = useTransition();
  return (
    <form
      className="grid gap-2 text-left text-[13px] font-medium normal-case tracking-normal text-tinta"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => { if (resultado(await crearColumna({ nombre, moneda, negocioId, saldo, despues }))) { avisar("Columna agregada."); cerrar(); } });
      }}
    >
      <input autoFocus value={nombre} maxLength={40} required aria-label="Nombre del banco" placeholder="Nombre del banco" onChange={(e) => setNombre(e.target.value.toUpperCase())} className={cx(campo, "uppercase")} />
      <div className="grid grid-cols-2 gap-2">
        <select value={negocioId} onChange={(e) => setNegocioId(Number(e.target.value))} aria-label="Empresa" className={campo}>
          {negocios.map((n) => <option key={n.id} value={n.id}>{n.nombre}</option>)}
        </select>
        <select value={moneda} onChange={(e) => setMoneda(e.target.value as "PEN" | "USD")} aria-label="Moneda" className={campo}>
          <option value="PEN">Soles</option>
          <option value="USD">Dólares</option>
        </select>
      </div>
      <input value={saldo} inputMode="decimal" aria-label="Saldo inicial" placeholder="Saldo inicial (0.00)" onChange={(e) => setSaldo(e.target.value.replace(/[^0-9.,-]/g, ""))} className={cx(campo, "cifra text-right")} />
      <div className="flex justify-end gap-1.5 pt-0.5">
        <button type="button" onClick={cerrar} className="h-8 rounded-md px-3 text-[13px] font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
        <button type="submit" disabled={ocupado || nombre.trim().length < 2} className="h-8 rounded-md bg-[#1a7f43] px-3 text-[13px] font-semibold text-white hover:bg-[#156b38] disabled:opacity-50">
          {ocupado ? "Guardando…" : "Agregar"}
        </button>
      </div>
    </form>
  );
}

/** Nombre escrito en el mismo encabezado. Enter guarda, Escape cancela. */
function EditorTitulo({ inicial, guardar, cancelar }: { inicial: string; guardar: (t: string) => Promise<boolean>; cancelar: () => void }) {
  const [texto, setTexto] = useState(inicial);
  const [ocupado, iniciar] = useTransition();
  const enviar = () => {
    const t = texto.trim();
    if (!t || t === inicial) return cancelar();
    iniciar(async () => { if (await guardar(t)) cancelar(); });
  };
  return (
    <form className="flex h-full items-center gap-0.5 px-1" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <input autoFocus value={texto} maxLength={40} disabled={ocupado} aria-label="Nombre de la columna"
        onChange={(e) => setTexto(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Escape") cancelar(); }}
        className="h-7 min-w-0 flex-1 rounded border border-white/70 bg-white px-1.5 text-center text-[12.5px] font-bold uppercase text-[#1b1b1b] outline-none focus:ring-2 focus:ring-[#1a7f43]" />
      <button type="submit" disabled={ocupado} aria-label="Guardar nombre" className="grid size-6 shrink-0 place-items-center rounded hover:bg-black/10"><Check className="size-3.5" /></button>
      <button type="button" onClick={cancelar} aria-label="Cancelar" className="grid size-6 shrink-0 place-items-center rounded hover:bg-black/10"><X className="size-3.5" /></button>
    </form>
  );
}

/**
 * Encabezado de la columna de saldo de un banco, con sus controles discretos (al pasar el mouse):
 * «⋮» para cambiar el nombre o quitarla, y «+» en su borde derecho para agregar una cuenta a su lado.
 */
export function EncabezadoBanco({ bloque, negocios }: { bloque: BloqueBanco; negocios: Negocio[] }) {
  const [menu, setMenu] = useState<Posicion | null>(null);
  const [nueva, setNueva] = useState<Posicion | null>(null);
  const [editando, setEditando] = useState(false);
  const [, iniciar] = useTransition();
  const refMenu = useRef<HTMLButtonElement>(null);
  const refNueva = useRef<HTMLButtonElement>(null);

  if (editando) {
    return <EditorTitulo inicial={bloque.titulo} cancelar={() => setEditando(false)}
      guardar={async (t) => resultado(await renombrarColumna(bloque.cuentaId, t, bloque.titulo))} />;
  }
  return (
    <div className="group/col relative flex h-full items-center justify-center px-1.5">
      <span className="block truncate" title={bloque.titulo}>{bloque.titulo}</span>
      {bloque.activo && (
        <div className="absolute right-0.5 top-1/2 -translate-y-1/2">
          <button ref={refMenu} type="button" onClick={() => setMenu(menu ? null : posicionDe(refMenu.current, 176))} aria-label={`Opciones de la columna ${bloque.titulo}`} aria-expanded={Boolean(menu)}
            className={cx("grid size-6 place-items-center rounded transition hover:bg-white/20 hover:opacity-100 focus-visible:opacity-100",
              menu ? "opacity-100" : "opacity-0 group-hover/col:opacity-60")}>
            <EllipsisVertical className="size-3.5" aria-hidden />
          </button>
          {menu && (
            <Flotante ancla={refMenu} pos={menu} ancho={176} cerrar={() => setMenu(null)}>
            <div role="menu" className="overflow-hidden rounded-lg py-1">
              <button type="button" role="menuitem" onClick={() => { setMenu(null); setEditando(true); }} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-fondo">
                <Pencil className="size-3.5 text-tinta-3" aria-hidden /> Cambiar nombre
              </button>
              <button type="button" role="menuitem" className="flex w-full items-center gap-2 px-3 py-2 text-peligro hover:bg-peligro-suave"
                onClick={() => {
                  setMenu(null);
                  if (confirm(`¿Quitar la columna ${bloque.titulo}? Sus movimientos se conservan.`)) {
                    iniciar(async () => { if (resultado(await quitarColumna(bloque.cuentaId, bloque.titulo))) avisar("Columna quitada."); });
                  }
                }}>
                <Trash2 className="size-3.5" aria-hidden /> Quitar columna
              </button>
            </div>
            </Flotante>
          )}
        </div>
      )}
      <div className="absolute -right-2.5 top-0 z-30 -translate-y-1/2">
        <button ref={refNueva} type="button" onClick={() => setNueva(nueva ? null : posicionDe(refNueva.current, 288))} aria-label={`Agregar una cuenta después de ${bloque.titulo}`} title="Agregar columna"
          className={cx("grid size-5 place-items-center rounded-full border border-[#1a7f43]/50 bg-white text-[#1a7f43] shadow-sm transition hover:scale-110 hover:border-[#1a7f43] hover:bg-[#eaf5ee]",
            nueva ? "opacity-100" : "opacity-0 group-hover/col:opacity-100 focus-visible:opacity-100")}>
          <Plus className="size-3" strokeWidth={2.5} aria-hidden />
        </button>
        {nueva && (
          <Flotante ancla={refNueva} pos={nueva} ancho={288} cerrar={() => setNueva(null)}>
            <div className="p-3">
              <FormularioNueva despues={bloque.cuentaId} negocios={negocios} cerrar={() => setNueva(null)} />
            </div>
          </Flotante>
        )}
      </div>
    </div>
  );
}
