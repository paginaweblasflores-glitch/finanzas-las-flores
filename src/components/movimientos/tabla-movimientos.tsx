"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import { Ban, Clock, LoaderCircle, MoreHorizontal, Pencil, Receipt, X, XCircle } from "lucide-react";
import { anularMovimiento } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import { Paginacion, usePaginacion } from "@/components/paginacion";
import { EstadoVacio, Insignia, MontoMovimiento } from "@/components/ui";
import type { Movimiento, Rol } from "@/lib/tipos";
import { cx, fechaLarga } from "@/lib/utils";
import { FormularioMovimiento, type ContextoFormulario } from "./formulario-movimiento";

export interface Diccionarios {
  cuentas: Record<number, { nombre: string; moneda: "PEN" | "USD"; tipo: string }>;
  negocios: Record<number, { nombre: string; color: string }>;
  detalles: Record<number, { categoria: string; detalle: string }>;
}

interface Props {
  movimientos: Movimiento[];
  dic: Diccionarios;
  ctx: ContextoFormulario;
  perfilId: string;
  rol: Rol;
  /** Caja desde cuyo punto de vista se muestran las transferencias (entrada/salida). */
  cuentaVista?: number | null;
}


export function TablaMovimientos({ movimientos, dic, ctx, perfilId, rol, cuentaVista }: Props) {
  const pag = usePaginacion(movimientos);
  const [editar, setEditar] = useState<Movimiento | null>(null);
  const [anular, setAnular] = useState<Movimiento | null>(null);
  // Menú flotante en posición fija: así no lo recorta el contenedor con scroll de la tabla
  const [menu, setMenu] = useState<{ mov: Movimiento; top: number; right: number } | null>(null);

  const abrirMenu = (m: Movimiento, boton: HTMLElement) => {
    if (menu?.mov.id === m.id) return setMenu(null);
    const r = boton.getBoundingClientRect();
    const alto = 96;
    const top = r.bottom + 4 + alto > window.innerHeight ? r.top - alto - 4 : r.bottom + 4;
    setMenu({ mov: m, top, right: window.innerWidth - r.right });
  };

  const porDia = useMemo(() => {
    const grupos: { fecha: string; filas: Movimiento[] }[] = [];
    for (const m of pag.visibles) {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo?.fecha === m.fecha) ultimo.filas.push(m);
      else grupos.push({ fecha: m.fecha, filas: [m] });
    }
    return grupos;
  }, [pag.visibles]);

  const puedeEditar = (m: Movimiento) =>
    !m.anulado &&
    !m.origen_id &&
    m.estado !== "rechazado" &&
    m.flujo === ctx.flujo &&
    // Gerencia solo supervisa; cada contadora corrige lo que ella registró
    rol !== "gerente" &&
    m.creado_por === perfilId;

  if (movimientos.length === 0) {
    return <EstadoVacio icono={Receipt} titulo="Sin movimientos en este periodo" texto="Cuando registres ingresos, egresos o entregas, aparecerán aquí ordenados por fecha." />;
  }

  return (
    <>
      <div className="desplazable overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-borde-cabecera bg-cabecera text-left text-xs font-semibold uppercase tracking-wide text-tinta-2">
              <th className="px-5 py-3">Concepto</th>
              <th className="px-3 py-3">Negocio</th>
              <th className="px-3 py-3">Cuenta</th>
              <th className="px-3 py-3">Responsable</th>
              <th className="px-3 py-3">Comprobante</th>
              <th className="px-3 py-3 text-right">Importe</th>
              <th className="w-12 px-3 py-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {porDia.map((g) => filasDelDia(g))}
          </tbody>
        </table>
      </div>
      <Paginacion estado={pag} nombre="movimientos" />

      {menu && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} onWheel={() => setMenu(null)} aria-hidden />
          <div
            role="menu"
            style={{ top: menu.top, right: menu.right }}
            className="fixed z-40 w-40 overflow-hidden rounded-xl border border-borde bg-superficie p-1 shadow-flotante animar-aparecer"
          >
            <button role="menuitem" autoFocus onClick={() => { setEditar(menu.mov); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-fondo">
              <Pencil className="size-4 text-tinta-3" /> Editar
            </button>
            <button role="menuitem" onClick={() => { setAnular(menu.mov); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-peligro hover:bg-peligro-suave">
              <Ban className="size-4" /> Anular
            </button>
          </div>
        </>
      )}
      {editar && <FormularioMovimiento ctx={ctx} movimiento={editar} onCerrar={() => setEditar(null)} />}
      {anular && <DialogoAnular movimiento={anular} onCerrar={() => setAnular(null)} />}
    </>
  );

  function filasDelDia(grupo: { fecha: string; filas: Movimiento[] }) {
    return (
      <Fragment key={grupo.fecha}>
        <tr className="bg-fondo/60">
          <td colSpan={7} className="px-5 py-1.5 text-xs font-semibold text-tinta-2">{fechaLarga(grupo.fecha)}</td>
        </tr>
        {grupo.filas.map((m) => {
          const det = m.subcategoria_id ? dic.detalles[m.subcategoria_id] : null;
          const origen = dic.cuentas[m.cuenta_id];
          const destino = m.cuenta_destino_id ? dic.cuentas[m.cuenta_destino_id] : null;
          const negocio = dic.negocios[m.negocio_id];
          const direccion =
            m.tipo !== "transferencia" ? m.tipo
            : cuentaVista ? (m.cuenta_destino_id === cuentaVista ? "entrada" : "salida")
            : "transferencia";
          const titulo = det
            ? det.categoria
            : destino?.tipo === "caja_menor"
              ? `Entrega a ${destino.nombre}`
              : cuentaVista && m.cuenta_destino_id === cuentaVista
                ? "Recibido del flujo mayor"
                : "Traslado entre cuentas";
          return (
            <tr key={m.id} className={cx("border-b border-borde/70 transition hover:bg-superficie-2", m.anulado && "bg-fondo/40")}>
              <td className="px-5 py-3">
                <p className={cx("font-medium text-tinta", m.anulado && "line-through opacity-60")}>
                  {titulo}
                  {det && <span className="font-normal text-tinta-3"> · {det.detalle}</span>}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-tinta-3">
                  {m.descripcion && <span className="max-w-[320px] truncate">{m.descripcion}</span>}
                  {m.medio_pago && m.medio_pago !== "efectivo" && <Insignia>{m.medio_pago === "tarjeta" ? "Tarjeta" : m.medio_pago === "yape" ? "Yape" : "Depósito"}</Insignia>}
                  {m.estado === "pendiente" && (
                    <Insignia tono="aviso"><Clock className="size-3" aria-hidden />Por confirmar</Insignia>
                  )}
                  {m.estado === "rechazado" && (
                    <Insignia tono="peligro"><XCircle className="size-3" aria-hidden />Rechazada{m.nota_estado ? `: ${m.nota_estado}` : ""}</Insignia>
                  )}
                  {m.anulado && <Insignia tono="peligro"><Ban className="size-3" aria-hidden />Anulado{m.anulado_motivo ? `: ${m.anulado_motivo}` : ""}</Insignia>}
                  {m.origen_id && <Insignia tono="info">Automático</Insignia>}
                </div>
              </td>
              <td className="px-3 py-3">
                <span className="inline-flex items-center gap-1.5 text-tinta-2">
                  <span className="size-2 rounded-full" style={{ background: negocio?.color }} aria-hidden />
                  <span className="max-w-[120px] truncate">{negocio?.nombre.replace("Restaurante ", "").replace("Restobar ", "")}</span>
                </span>
              </td>
              <td className="px-3 py-3 text-tinta-2">
                <span className="block max-w-[180px] truncate">{origen?.nombre}</span>
                {destino && <span className="block max-w-[180px] truncate text-xs text-tinta-3">→ {destino.nombre}</span>}
              </td>
              <td className="px-3 py-3 text-tinta-2"><span className="block max-w-[120px] truncate">{m.responsable ?? "—"}</span></td>
              <td className="px-3 py-3 font-mono text-xs text-tinta-2">{m.comprobante ?? "—"}</td>
              <td className="whitespace-nowrap px-3 py-3 text-right">
                <MontoMovimiento tipo={direccion} importe={m.importe} moneda={origen?.moneda} tachado={m.anulado || m.estado === "rechazado"} />
              </td>
              <td className="px-3 py-3">
                {puedeEditar(m) && (
                  <button
                    onClick={(e) => abrirMenu(m, e.currentTarget)}
                    aria-label="Acciones del movimiento"
                    aria-expanded={menu?.mov.id === m.id}
                    className="grid size-8 place-items-center rounded-lg text-tinta-3 hover:bg-fondo hover:text-tinta"
                  >
                    <MoreHorizontal className="size-4" />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </Fragment>
    );
  }
}

export function DialogoAnular({ movimiento, onCerrar }: { movimiento: Movimiento; onCerrar: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-anular">
      <div className="absolute inset-0 bg-tinta/40" onClick={onCerrar} />
      <div className="relative w-full max-w-md rounded-2xl bg-superficie p-6 shadow-flotante animar-aparecer">
        <button onClick={onCerrar} aria-label="Cerrar" className="absolute right-4 top-4 text-tinta-3 hover:text-tinta"><X className="size-5" /></button>
        <span className="grid size-10 place-items-center rounded-xl bg-peligro-suave text-peligro"><Ban className="size-5" /></span>
        <h2 id="titulo-anular" className="mt-3 text-lg font-semibold">Anular movimiento</h2>
        <p className="mt-1 text-sm text-tinta-2">
          Deja de sumar en saldos y reportes, pero queda en el historial con el motivo. Si es una venta con tarjeta, también se anula su comisión.
        </p>
        <label htmlFor="motivo" className="mb-1.5 mt-4 block text-sm font-medium">Motivo</label>
        <input
          id="motivo"
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Ej.: monto mal digitado, duplicado…"
          className="h-11 w-full rounded-xl border border-borde-fuerte px-3.5 outline-none focus:border-primario focus:ring-4 focus:ring-primario/15"
        />
        {error && <p className="mt-2 text-sm text-peligro">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCerrar} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
          <button
            disabled={pendiente}
            onClick={() =>
              iniciar(async () => {
                const r = await anularMovimiento(movimiento.id, motivo);
                if (!r.ok) return setError(r.error);
                avisar(r.mensaje ?? "Anulado.");
                onCerrar();
              })
            }
            className="flex h-10 items-center gap-2 rounded-xl bg-peligro px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-60"
          >
            {pendiente && <LoaderCircle className="size-4 animate-spin" />}
            Anular
          </button>
        </div>
      </div>
    </div>
  );
}
