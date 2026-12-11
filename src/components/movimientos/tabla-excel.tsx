"use client";

import { useEffect, useState } from "react";
import { Ban, Clock, MoreHorizontal, Pencil, Receipt, XCircle } from "lucide-react";
import { Paginacion, usePaginacion } from "@/components/paginacion";
import { EstadoVacio } from "@/components/ui";
import type { Movimiento, Rol } from "@/lib/tipos";
import { cx, soles } from "@/lib/utils";
import { FormularioMovimiento, type ContextoFormulario } from "./formulario-movimiento";
import { DialogoAnular, type Diccionarios } from "./tabla-movimientos";

/** Una fila ya calculada en el servidor: importe con signo (+ entra, − sale) y saldo después de ella. */
export interface FilaExcel {
  m: Movimiento;
  importe: number;
  saldo: number | null;
}

interface Props {
  filas: FilaExcel[];
  cuentaId: number;
  moneda: "PEN" | "USD";
  saldoInicial: number | null;
  saldoFinal: number | null;
  etiquetaInicio: string;
  dic: Diccionarios;
  ctx: ContextoFormulario;
  perfilId: string;
  rol: Rol;
  /** «mayor»: columnas del Excel de Ivi; «menor»: las del Excel de caja menor de Flor. */
  variante?: "mayor" | "menor";
}

/** Columnas de texto de cada Excel (las de fecha, comprobante, importe y saldo son comunes). */
const CABECERAS = {
  mayor: ["Empresa", "Concepto", "Detalle 1", "Detalle 2"],
  menor: ["Concepto", "Detalle", "Descripción", "Responsable"],
};
const VERDES = new Set(["Ventas", "Ingresa flujo mayor"]);

const fecha = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)}`;
const corto = (nombre?: string) => (nombre ?? "").replace("Restaurante ", "").replace("Restobar ", "");

/**
 * Tabla con las mismas columnas y el mismo orden que el Excel de cada contadora:
 * flujo mayor: Fecha · Empresa · Concepto · Detalle 1 · Detalle 2 · Comprobante · Importe · Saldo;
 * flujo menor: Fecha · Concepto · Detalle · Descripción · Responsable · Comprobante · Importe · Saldo.
 * Lo más antiguo arriba y lo nuevo al final; abre en la última página.
 */
export function TablaExcel({ filas, cuentaId, moneda, saldoInicial, saldoFinal, etiquetaInicio, dic, ctx, perfilId, rol, variante = "mayor" }: Props) {
  const pag = usePaginacion(filas, 25, true);
  const [editar, setEditar] = useState<Movimiento | null>(null);
  const [anular, setAnular] = useState<Movimiento | null>(null);
  const [menu, setMenu] = useState<{ mov: Movimiento; top: number; right: number } | null>(null);
  // Fila recién guardada: se resalta y la tabla salta a su página
  const [nuevo, setNuevo] = useState<number | null>(null);
  const [mostrado, setMostrado] = useState<number | null>(null);

  useEffect(() => {
    const oir = (e: Event) => setNuevo(Number((e as CustomEvent).detail));
    window.addEventListener("movimiento-guardado", oir);
    return () => window.removeEventListener("movimiento-guardado", oir);
  }, []);

  const indiceNuevo = nuevo === null ? -1 : filas.findIndex((f) => f.m.id === nuevo);
  if (indiceNuevo >= 0 && mostrado !== nuevo) {
    setMostrado(nuevo);
    pag.irA(Math.floor(indiceNuevo / pag.porPagina) + 1);
  }

  useEffect(() => {
    if (mostrado !== null) document.querySelector(`[data-mov="${mostrado}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [mostrado]);

  const abrirMenu = (m: Movimiento, boton: HTMLElement) => {
    if (menu?.mov.id === m.id) return setMenu(null);
    const r = boton.getBoundingClientRect();
    const alto = 96;
    const top = r.bottom + 4 + alto > window.innerHeight ? r.top - alto - 4 : r.bottom + 4;
    setMenu({ mov: m, top, right: window.innerWidth - r.right });
  };

  const puedeEditar = (m: Movimiento) =>
    !m.anulado && !m.origen_id && m.estado !== "rechazado" && m.flujo === ctx.flujo && rol !== "gerente" && m.creado_por === perfilId;

  const cuenta = (id: number | null) => (id ? dic.cuentas[id]?.nombre : undefined);

  /** Concepto y detalles como los escribe Flor en su Excel de caja menor. */
  function columnasMenor(m: Movimiento) {
    const det = m.subcategoria_id ? dic.detalles[m.subcategoria_id] : null;
    if (det) return { concepto: det.categoria, d1: det.detalle, d2: m.descripcion, d3: m.responsable };
    if (m.tipo === "transferencia" && m.cuenta_destino_id === cuentaId) {
      return { concepto: "Ingresa flujo mayor", d1: cuenta(m.cuenta_id) ?? "", d2: m.descripcion, d3: m.responsable };
    }
    if (m.tipo === "transferencia") return { concepto: "Devolución", d1: `a ${cuenta(m.cuenta_destino_id)}`, d2: m.descripcion, d3: m.responsable };
    return { concepto: m.tipo === "ingreso" ? "Otros ingresos" : "Otros gastos", d1: "", d2: m.descripcion, d3: m.responsable };
  }

  /** Concepto y detalles como los escribe la contadora en su Excel. */
  function columnas(m: Movimiento) {
    const det = m.subcategoria_id ? dic.detalles[m.subcategoria_id] : null;
    if (det) return { concepto: det.categoria, d1: det.detalle, d2: m.responsable ?? m.descripcion };
    const sale = m.cuenta_id === cuentaId;
    const destino = m.cuenta_destino_id ? dic.cuentas[m.cuenta_destino_id] : null;
    if (destino?.tipo === "caja_menor") return { concepto: "Flujo menor", d1: destino.nombre.replace("Caja ", ""), d2: m.responsable };
    const concepto = m.medio_pago === "tarjeta" ? "Culqi" : m.medio_pago === "yape" ? "Yape" : "Transferencias";
    const otra = sale ? `a ${cuenta(m.cuenta_destino_id)}` : `de ${cuenta(m.cuenta_id)}`;
    return { concepto, d1: otra, d2: m.responsable ?? (concepto === "Transferencias" ? m.descripcion : null) };
  }

  // Totales con la misma regla que el saldo: una entrega que llega aún sin confirmar no suma
  const vivas = filas.filter(
    (f) => !f.m.anulado && f.m.estado !== "rechazado" && !(f.m.estado === "pendiente" && f.m.cuenta_destino_id === cuentaId),
  );
  const entro = vivas.reduce((s, f) => s + Math.max(f.importe, 0), 0);
  const salio = vivas.reduce((s, f) => s + Math.min(f.importe, 0), 0);
  const ultima = pag.pagina === pag.paginas;
  // Como en el Excel de flujo mayor: la columna de saldo siempre lleva fondo de color
  const fondoSaldo = variante === "mayor" && "bg-info-suave";
  const th = "sticky top-0 z-10 border-b border-borde-cabecera bg-cabecera px-2 py-3 text-left text-[13px] font-semibold text-tinta-2";

  return (
    <>
      <div className="desplazable max-h-[calc(100vh-12rem)] overflow-auto">
        <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className={cx(th, "pl-5")}>Fecha</th>
              {CABECERAS[variante].map((c) => <th key={c} className={th}>{c}</th>)}
              <th className={th}>Comprobante</th>
              <th className={cx(th, "text-right")}>Importe</th>
              <th className={cx(th, "text-right")}>Saldo</th>
              <th className={cx(th, "w-10")}><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {pag.pagina === 1 && (
              <tr className="bg-superficie-2">
                <td colSpan={7} className="border-b border-borde py-2.5 pl-5 pr-3 font-semibold text-tinta-2">{etiquetaInicio}</td>
                <td className={cx("cifra whitespace-nowrap border-b border-borde px-3 py-2.5 text-right font-semibold", fondoSaldo, (saldoInicial ?? 0) < 0 ? "text-peligro" : "text-tinta")}>
                  {saldoInicial === null ? "—" : soles(saldoInicial, moneda)}
                </td>
                <td className="border-b border-borde" />
              </tr>
            )}
            {filas.length === 0 && (
              <tr>
                <td colSpan={9}>
                  <EstadoVacio icono={Receipt} titulo="Sin registros en este mes"
                    texto={variante === "menor"
                      ? "Cuando registre un gasto o reciba dinero del flujo mayor, aparecerá aquí al final."
                      : "Cuando registre una venta, un pago o una entrega en esta cuenta, aparecerá aquí al final."}
                  />
                </td>
              </tr>
            )}
            {pag.visibles.map(({ m, importe, saldo }) => {
              const tachado = m.anulado || m.estado === "rechazado";
              const td = "border-b border-borde/80 px-2 py-2.5";
              const negocio = dic.negocios[m.negocio_id];
              let concepto: string;
              let textos: [string | null, string | null, string | null];
              if (variante === "menor") {
                const c = columnasMenor(m);
                concepto = c.concepto;
                textos = [c.d1, c.d2, c.d3];
              } else {
                const c = columnas(m);
                concepto = c.concepto;
                textos = [c.d1, c.d2 ?? null, null];
              }
              const chip = (
                <span
                  className={cx(
                    "inline-block max-w-[140px] rounded-md px-2 py-0.5 font-medium leading-snug",
                    VERDES.has(concepto) && "bg-exito-suave text-exito",
                    concepto === "Flujo menor" && "bg-aviso-suave text-aviso",
                    tachado && "line-through",
                  )}
                >
                  {concepto}
                </span>
              );
              const estado = (
                <>
                  {m.estado === "pendiente" && !m.anulado && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-aviso"><Clock className="size-3" aria-hidden />Por confirmar</span>
                  )}
                  {m.estado === "rechazado" && (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-peligro"><XCircle className="size-3" aria-hidden />Rechazada</span>
                  )}
                  {m.anulado && (
                    <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-peligro" title={m.anulado_motivo ?? undefined}>
                      <Ban className="size-3" aria-hidden />Anulado{m.anulado_motivo ? `: ${m.anulado_motivo}` : ""}
                    </span>
                  )}
                </>
              );
              return (
                <tr key={m.id} data-mov={m.id} className={cx("transition hover:bg-primario-suave/40", m.id === mostrado && "fila-nueva", tachado && "text-tinta-3")}>
                  <td className={cx(td, "cifra whitespace-nowrap pl-5 text-tinta-2")}>{fecha(m.fecha)}</td>
                  {variante === "menor" ? (
                    <>
                      <td className={td}>{chip}</td>
                      <td className={td}><span className="block max-w-[150px] truncate">{textos[0]}</span></td>
                      <td className={td}>
                        <span className="block max-w-[200px] truncate" title={textos[1] ?? undefined}>{textos[1] ?? ""}</span>
                        {estado}
                      </td>
                      <td className={td}><span className="block max-w-[120px] truncate">{textos[2] ?? ""}</span></td>
                    </>
                  ) : (
                    <>
                      <td className={td}>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="size-2 rounded-full" style={{ background: negocio?.color }} aria-hidden />
                          {corto(negocio?.nombre)}
                        </span>
                      </td>
                      <td className={td}>{chip}</td>
                      <td className={td}><span className="block max-w-[170px] truncate">{textos[0]}</span></td>
                      <td className={td}>
                        <span className="block max-w-[130px] truncate">{textos[1] ?? ""}</span>
                        {estado}
                      </td>
                    </>
                  )}
                  <td className={cx(td, "whitespace-nowrap font-mono text-sm text-tinta-2")}>{m.comprobante ?? ""}</td>
                  <td className={cx(td, "cifra whitespace-nowrap text-right", tachado && "line-through", !tachado && importe < 0 && "bg-peligro-suave text-peligro")}>
                    {soles(importe, moneda)}
                  </td>
                  <td className={cx(td, "cifra whitespace-nowrap text-right font-semibold", fondoSaldo, saldo !== null && saldo < 0 ? "text-peligro" : "text-tinta")}>
                    {saldo === null ? "—" : soles(saldo, moneda)}
                  </td>
                  <td className={cx(td, "py-1")}>
                    {puedeEditar(m) && (
                      <button
                        onClick={(e) => abrirMenu(m, e.currentTarget)}
                        aria-label="Corregir o anular"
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
          </tbody>
          {filas.length > 0 && ultima && (
            <tfoot>
              <tr className="bg-superficie-2 font-semibold">
                <td colSpan={6} className="border-t-2 border-borde-fuerte py-3 pl-5 pr-3 text-tinta-2">
                  Total del mes
                  <span className="ml-3 font-normal text-tinta-3">
                    Entró <b className="cifra text-exito">{soles(entro, moneda)}</b> · Salió <b className="cifra text-peligro">{soles(-salio, moneda)}</b>
                  </span>
                </td>
                <td className={cx("cifra whitespace-nowrap border-t-2 border-borde-fuerte px-3 py-3 text-right", entro + salio < 0 ? "text-peligro" : "text-tinta")}>
                  {soles(entro + salio, moneda)}
                </td>
                <td className={cx("cifra whitespace-nowrap border-t-2 border-borde-fuerte px-3 py-3 text-right", fondoSaldo, (saldoFinal ?? 0) < 0 ? "text-peligro" : "text-tinta")}>
                  {saldoFinal === null ? "—" : soles(saldoFinal, moneda)}
                </td>
                <td className="border-t-2 border-borde-fuerte" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <Paginacion estado={pag} nombre="registros" />

      {menu && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenu(null)} onWheel={() => setMenu(null)} aria-hidden />
          <div role="menu" style={{ top: menu.top, right: menu.right }} className="fixed z-40 w-40 overflow-hidden rounded-xl border border-borde bg-superficie p-1 shadow-flotante animar-aparecer">
            <button role="menuitem" autoFocus onClick={() => { setEditar(menu.mov); setMenu(null); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-fondo">
              <Pencil className="size-4 text-tinta-3" /> Corregir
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
}
