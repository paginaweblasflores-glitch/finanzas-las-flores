"use client";

import { useState, useTransition } from "react";
import { Check, ChevronRight, Lock, LockOpen, LoaderCircle, Pencil, Plus, X } from "lucide-react";
import { avisar } from "@/components/avisos";
import { Paginacion, usePaginacion } from "@/components/paginacion";
import { Insignia } from "@/components/ui";
import type { Categoria, Cuenta, LineaPyg, Negocio, Parametro, Perfil, ResultadoAccion } from "@/lib/tipos";
import { indiceCierres, type Ambito, type Cierre } from "@/lib/cierres";
import { cx, MESES, soles } from "@/lib/utils";
import { alternarCierre, guardarCategoria, guardarCuenta, guardarDetalle, guardarParametros } from "./actions";
import { Desplegable } from "@/components/desplegable";

const campo = "h-10 w-full rounded-xl border border-borde-fuerte bg-white px-3 text-sm outline-none focus:border-primario focus:ring-4 focus:ring-primario/15";

function useAccion() {
  const [pendiente, iniciar] = useTransition();
  const ejecutar = (fn: () => Promise<ResultadoAccion>, alTerminar?: () => void) =>
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) return avisar(r.error, "error");
      avisar(r.mensaje ?? "Guardado.");
      alTerminar?.();
    });
  return { pendiente, ejecutar };
}

/* ================================================================== */
/* Conceptos y detalles                                                */
/* ================================================================== */
export function PanelConceptos({ categorias, lineas, negocios }: { categorias: Categoria[]; lineas: LineaPyg[]; negocios: Negocio[] }) {
  const [flujo, setFlujo] = useState<"menor" | "mayor">("menor");
  // Flujo menor: cada empresa tiene su propia lista (la de su caja)
  const conLista = negocios.filter((n) => categorias.some((c) => c.flujo === "menor" && c.negocio_id === n.id));
  const [empresa, setEmpresa] = useState<number | null>(conLista[0]?.id ?? null);
  const deEmpresa = flujo === "menor" && conLista.length > 0 ? empresa : null;
  const [abierta, setAbierta] = useState<number | null>(null);
  const [nuevaCat, setNuevaCat] = useState<{ tipo: "ingreso" | "egreso"; nombre: string } | null>(null);
  const { pendiente, ejecutar } = useAccion();
  const lista = categorias.filter((c) => c.flujo === flujo && (deEmpresa === null || c.negocio_id === deEmpresa));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borde px-5 py-3">
        <div className="flex gap-1 rounded-xl bg-fondo p-1">
          {(["menor", "mayor"] as const).map((f) => (
            <button key={f} onClick={() => setFlujo(f)} className={cx("h-8 rounded-lg px-3 text-sm font-semibold", flujo === f ? "bg-superficie text-tinta shadow-tarjeta" : "text-tinta-2")}>
              Flujo {f}
            </button>
          ))}
        </div>
        {flujo === "menor" && conLista.length > 1 && (
          <div className="flex gap-1 rounded-xl bg-fondo p-1">
            {conLista.map((n) => (
              <button key={n.id} onClick={() => setEmpresa(n.id)} className={cx("h-8 rounded-lg px-3 text-sm font-semibold", empresa === n.id ? "bg-superficie text-tinta shadow-tarjeta" : "text-tinta-2")}>
                {n.nombre}
              </button>
            ))}
          </div>
        )}
      </div>

      {(["egreso", "ingreso"] as const).map((tipo) => (
        <div key={tipo} className="border-b border-borde last:border-0">
          <div className="flex items-center justify-between px-5 pb-2 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-tinta-3">{tipo === "egreso" ? "Egresos" : "Ingresos"}</p>
            <button onClick={() => setNuevaCat({ tipo, nombre: "" })} className="flex items-center gap-1 text-sm font-medium text-primario hover:underline">
              <Plus className="size-4" /> Nuevo concepto
            </button>
          </div>
          {nuevaCat?.tipo === tipo && (
            <div className="flex gap-2 px-5 pb-3">
              <input autoFocus value={nuevaCat.nombre} onChange={(e) => setNuevaCat({ tipo, nombre: e.target.value })} placeholder="Nombre del concepto" className={campo} />
              <button
                disabled={pendiente}
                onClick={() => ejecutar(() => guardarCategoria({ id: null, flujo, tipo, nombre: nuevaCat.nombre, activo: true, negocio_id: deEmpresa }), () => setNuevaCat(null))}
                className="h-10 rounded-xl bg-primario px-4 text-sm font-semibold text-white"
              >
                Crear
              </button>
              <button onClick={() => setNuevaCat(null)} className="h-10 rounded-xl px-3 text-sm text-tinta-2 hover:bg-fondo">Cancelar</button>
            </div>
          )}
          <ul>
            {lista.filter((c) => c.tipo === tipo).map((c) => (
              <li key={c.id} className="border-t border-borde/70">
                <button onClick={() => setAbierta(abierta === c.id ? null : c.id)} className="flex w-full items-center gap-2 px-5 py-3 text-left hover:bg-superficie-2">
                  <ChevronRight className={cx("size-4 text-tinta-3 transition", abierta === c.id && "rotate-90")} />
                  <span className={cx("flex-1 font-medium", !c.activo && "text-tinta-3 line-through")}>{c.nombre}</span>
                  <span className="text-xs text-tinta-3">{c.subcategorias.length} detalles</span>
                  {!c.activo && <Insignia>Inactivo</Insignia>}
                </button>
                {abierta === c.id && <DetallesCategoria categoria={c} lineas={lineas} />}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function DetallesCategoria({ categoria, lineas }: { categoria: Categoria; lineas: LineaPyg[] }) {
  const { pendiente, ejecutar } = useAccion();
  const [nuevo, setNuevo] = useState({ nombre: "", linea: categoria.subcategorias[0]?.linea_pyg ?? lineas[0]?.codigo ?? "" });
  const opcionesLineas = lineas.map((l) => ({ valor: l.codigo, texto: l.nombre }));
  const [nombreCat, setNombreCat] = useState(categoria.nombre);

  return (
    <div className="bg-fondo/50 px-5 pb-4 pl-11">
      <div className="mb-3 flex flex-wrap items-center gap-2 pt-1">
        <input value={nombreCat} onChange={(e) => setNombreCat(e.target.value)} className={cx(campo, "max-w-xs")} aria-label="Nombre del concepto" />
        <button
          disabled={pendiente || nombreCat === categoria.nombre}
          onClick={() => ejecutar(() => guardarCategoria({ id: categoria.id, flujo: categoria.flujo, tipo: categoria.tipo, nombre: nombreCat, activo: categoria.activo }))}
          className="h-10 rounded-xl border border-borde-fuerte bg-superficie px-3 text-sm font-medium disabled:opacity-50"
        >
          Renombrar
        </button>
        <button
          disabled={pendiente}
          onClick={() => ejecutar(() => guardarCategoria({ id: categoria.id, flujo: categoria.flujo, tipo: categoria.tipo, nombre: categoria.nombre, activo: !categoria.activo }))}
          className="h-10 rounded-xl px-3 text-sm font-medium text-tinta-2 hover:bg-superficie"
        >
          {categoria.activo ? "Desactivar concepto" : "Activar concepto"}
        </button>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-tinta-3">
            <th className="py-1.5 font-medium">Detalle</th>
            <th className="py-1.5 font-medium">Va a la línea del P&amp;G</th>
            <th className="w-24 py-1.5 text-right font-medium">Estado</th>
          </tr>
        </thead>
        <tbody>
          {categoria.subcategorias.map((s) => (
            <tr key={s.id} className="border-t border-borde/60">
              <td className={cx("py-2 pr-3", !s.activo && "text-tinta-3 line-through")}>{s.nombre}</td>
              <td className="py-2 pr-3">
                <Desplegable
                  valorInicial={s.linea_pyg}
                  disabled={pendiente}
                  alCambiar={(v) => ejecutar(() => guardarDetalle({ id: s.id, categoria_id: categoria.id, nombre: s.nombre, linea_pyg: v, activo: s.activo }))}
                  opciones={opcionesLineas}
                  className={cx(campo, "h-9 max-w-xs")}
                  aria-label={`Línea del P&G para ${s.nombre}`}
                />
              </td>
              <td className="py-2 text-right">
                <button
                  disabled={pendiente}
                  onClick={() => ejecutar(() => guardarDetalle({ id: s.id, categoria_id: categoria.id, nombre: s.nombre, linea_pyg: s.linea_pyg, activo: !s.activo }))}
                  className="text-xs font-medium text-primario hover:underline"
                >
                  {s.activo ? "Desactivar" : "Activar"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Nuevo detalle" className={cx(campo, "max-w-[220px]")} />
        <Desplegable valor={nuevo.linea} alCambiar={(v) => setNuevo({ ...nuevo, linea: v })} opciones={opcionesLineas} className={cx(campo, "max-w-xs")} aria-label="Línea del P&G" />
        <button
          disabled={pendiente || !nuevo.nombre.trim()}
          onClick={() => ejecutar(() => guardarDetalle({ id: null, categoria_id: categoria.id, nombre: nuevo.nombre, linea_pyg: nuevo.linea, activo: true }), () => setNuevo({ ...nuevo, nombre: "" }))}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-primario px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          <Plus className="size-4" /> Agregar detalle
        </button>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Cuentas                                                             */
/* ================================================================== */
type BorradorCuenta = Omit<Cuenta, "id" | "flujo" | "orden" | "tipo" | "codigo" | "banco_id"> & { id: number | null; tipo: "efectivo" | "banco" | "caja_menor" };

export function PanelCuentas({ cuentas, negocios, perfiles, saldos }: { cuentas: Cuenta[]; negocios: Negocio[]; perfiles: Perfil[]; saldos: Record<number, number> }) {
  const [editando, setEditando] = useState<BorradorCuenta | null>(null);
  const { pendiente, ejecutar } = useAccion();
  const tipos: Partial<Record<Cuenta["tipo"], string>> = { efectivo: "Efectivo", banco: "Banco", caja_menor: "Caja menor" };

  const nueva: BorradorCuenta = { id: null, nombre: "", tipo: "banco", moneda: "PEN", negocio_id: negocios[0]?.id ?? null, responsable_id: null, saldo_inicial: 0, activo: true };

  return (
    <div>
      <div className="flex items-center justify-between border-b border-borde px-5 py-3">
        <span />
        <button onClick={() => setEditando(nueva)} className="flex h-9 items-center gap-1.5 rounded-xl bg-primario px-3 text-sm font-semibold text-white">
          <Plus className="size-4" /> Nueva cuenta
        </button>
      </div>
      <div className="desplazable overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead>
            <tr className="border-b border-borde-cabecera bg-cabecera text-left text-xs font-semibold uppercase tracking-wide text-cabecera-letra">
              <th className="px-5 py-3">Cuenta</th><th className="px-3 py-3">Tipo</th><th className="px-3 py-3">Negocio</th>
              <th className="px-3 py-3">Responsable</th><th className="px-3 py-3 text-right">Saldo inicial</th><th className="px-3 py-3 text-right">Saldo actual</th><th className="w-12" />
            </tr>
          </thead>
          <tbody>
            {cuentas.map((c) => (
              <tr key={c.id} className={cx("border-b border-borde/70", !c.activo && "opacity-50")}>
                <td className="px-5 py-3 font-medium">{c.nombre} {c.moneda === "USD" && <Insignia>USD</Insignia>}</td>
                <td className="px-3 py-3 text-tinta-2">{tipos[c.tipo]}</td>
                <td className="px-3 py-3 text-tinta-2">{negocios.find((n) => n.id === c.negocio_id)?.nombre ?? "—"}</td>
                <td className="px-3 py-3 text-tinta-2">{perfiles.find((p) => p.id === c.responsable_id)?.nombre ?? "—"}</td>
                <td className="cifra px-3 py-3 text-right">{soles(c.saldo_inicial, c.moneda)}</td>
                <td className="cifra px-3 py-3 text-right font-semibold">{soles(saldos[c.id] ?? 0, c.moneda)}</td>
                <td className="px-3 py-3">
                  <button onClick={() => setEditando({ id: c.id, nombre: c.nombre, tipo: c.tipo as BorradorCuenta["tipo"], moneda: c.moneda, negocio_id: c.negocio_id, responsable_id: c.responsable_id, saldo_inicial: c.saldo_inicial, activo: c.activo })} aria-label={`Editar ${c.nombre}`} className="grid size-8 place-items-center rounded-lg text-tinta-3 hover:bg-fondo hover:text-tinta">
                    <Pencil className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-tinta/40" onClick={() => setEditando(null)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-superficie p-6 shadow-flotante animar-aparecer">
            <button onClick={() => setEditando(null)} aria-label="Cerrar" className="absolute right-4 top-4 text-tinta-3"><X className="size-5" /></button>
            <h2 className="text-lg font-semibold">{editando.id ? "Editar cuenta" : "Nueva cuenta"}</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2 text-sm font-medium">Nombre
                <input value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} className={cx(campo, "mt-1")} />
              </label>
              <label className="text-sm font-medium">Tipo
                <Desplegable valor={editando.tipo} alCambiar={(v) => setEditando({ ...editando, tipo: v as BorradorCuenta["tipo"] })} className={cx(campo, "mt-1")}
                  aria-label="Tipo" opciones={Object.entries(tipos).map(([v, t]) => ({ valor: v, texto: t }))} />
              </label>
              <label className="text-sm font-medium">Moneda
                <Desplegable valor={editando.moneda} alCambiar={(v) => setEditando({ ...editando, moneda: v as "PEN" | "USD" })} className={cx(campo, "mt-1")}
                  aria-label="Moneda" opciones={[{ valor: "PEN", texto: "Soles" }, { valor: "USD", texto: "Dólares" }]} />
              </label>
              <label className="text-sm font-medium">Negocio
                <Desplegable valor={editando.negocio_id ? String(editando.negocio_id) : ""} alCambiar={(v) => setEditando({ ...editando, negocio_id: Number(v) || null })} className={cx(campo, "mt-1")}
                  aria-label="Negocio" opciones={negocios.map((n) => ({ valor: String(n.id), texto: n.nombre }))} />
              </label>
              <label className="text-sm font-medium">Saldo inicial
                <input inputMode="decimal" value={String(editando.saldo_inicial)} onChange={(e) => setEditando({ ...editando, saldo_inicial: Number(e.target.value.replace(/[^0-9.-]/g, "")) || 0 })} className={cx(campo, "cifra mt-1")} />
              </label>
              {editando.tipo === "caja_menor" && (
                <label className="sm:col-span-2 text-sm font-medium">Responsable de la caja
                  <Desplegable valor={editando.responsable_id ?? ""} alCambiar={(v) => setEditando({ ...editando, responsable_id: v || null })} className={cx(campo, "mt-1")}
                    aria-label="Responsable de la caja"
                    opciones={[{ valor: "", texto: "Sin responsable (la registra gerencia)" }, ...perfiles.filter((p) => p.rol === "flujo_menor").map((p) => ({ valor: p.id, texto: p.nombre }))]} />
                </label>
              )}
              <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                <input type="checkbox" checked={editando.activo} onChange={(e) => setEditando({ ...editando, activo: e.target.checked })} className="size-4 accent-primario" />
                Cuenta activa
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEditando(null)} className="h-10 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">Cancelar</button>
              <button
                disabled={pendiente}
                onClick={() => ejecutar(() => guardarCuenta(editando), () => setEditando(null))}
                className="flex h-10 items-center gap-2 rounded-xl bg-primario px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {pendiente && <LoaderCircle className="size-4 animate-spin" />} Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Metas y escenarios                                                  */
/* ================================================================== */
export function PanelMetas({ parametros }: { parametros: Parametro[] }) {
  const [valores, setValores] = useState<Record<string, string>>(
    Object.fromEntries(parametros.map((p) => [p.clave, (p.valor * 100).toFixed(1).replace(/\.0$/, "")])),
  );
  const { pendiente, ejecutar } = useAccion();
  const grupos: Record<string, string> = { metas: "Metas de los KPIs", escenarios: "Escenarios del pronóstico", cobros: "Cobros" };

  return (
    <div className="p-5">
      <div className="grid gap-6 lg:grid-cols-3">
        {Object.entries(grupos).map(([g, titulo]) => (
          <fieldset key={g}>
            <legend className="mb-3 text-sm font-semibold">{titulo}</legend>
            <div className="space-y-3">
              {parametros.filter((p) => p.grupo === g).map((p) => (
                <label key={p.clave} className="flex items-center justify-between gap-3 text-sm text-tinta-2">
                  <span>{p.nombre}</span>
                  <span className="relative w-28 shrink-0">
                    <input
                      inputMode="decimal"
                      value={valores[p.clave] ?? ""}
                      onChange={(e) => setValores({ ...valores, [p.clave]: e.target.value.replace(/[^0-9.-]/g, "") })}
                      className={cx(campo, "cifra pr-10 text-right")}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-tinta-3">{p.unidad === "pp" ? "pp" : "%"}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-6 flex justify-end">
        <button
          disabled={pendiente}
          onClick={() => ejecutar(() => guardarParametros(parametros.map((p) => ({ clave: p.clave, valor: (Number(valores[p.clave]) || 0) / 100 }))))}
          className="flex h-10 items-center gap-2 rounded-xl bg-primario px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pendiente ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Guardar metas
        </button>
      </div>
    </div>
  );
}

/* ================================================================== */
/* Cierre de meses                                                     */
/* ================================================================== */
/** Columna de la tabla: lo que cierra una persona (flujo mayor, una caja menor o la administración de una empresa). */
export interface AmbitoCierre { ambito: Ambito; ref: number; nombre: string; quien: string }

export function PanelCierres({ periodos, actual, ambitos, cierres, perfiles }: {
  periodos: string[];
  actual: string;
  ambitos: AmbitoCierre[];
  cierres: Cierre[];
  perfiles: Perfil[];
}) {
  const { pendiente, ejecutar } = useAccion();
  const idx = indiceCierres(cierres);
  const pag = usePaginacion(periodos);
  const quien = (id: string | null) => perfiles.find((p) => p.id === id)?.nombre.split(" ")[0];
  const dia = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "2-digit", month: "short", timeZone: "America/Lima" });
  return (
    <div>
      <div className="desplazable overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 180 + ambitos.length * 170 }}>
          <thead>
            <tr className="border-b border-borde-cabecera bg-cabecera text-left text-xs font-semibold uppercase tracking-wide text-cabecera-letra">
              <th className="px-5 py-3">Mes</th>
              {ambitos.map((x) => (
                <th key={`${x.ambito}-${x.ref}`} className="px-3 py-3">
                  {x.nombre}
                  <span className="block text-[11px] font-medium normal-case tracking-normal text-tinta-3">{x.quien}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pag.visibles.map((p) => {
              const [a, m] = p.split("-").map(Number);
              const enCurso = p >= actual;
              return (
                <tr key={p} className="border-b border-borde/70">
                  <td className="px-5 py-2.5 font-medium">{MESES[m - 1]} {a}</td>
                  {ambitos.map((x) => {
                    const c = idx.de(x.ambito, x.ref, p);
                    if (enCurso) return <td key={`${x.ambito}-${x.ref}`} className="px-3 py-2.5 text-xs text-tinta-3">En curso</td>;
                    return (
                      <td key={`${x.ambito}-${x.ref}`} className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <button
                            disabled={pendiente}
                            title={c ? "Reabrir el mes" : "Cerrar el mes"}
                            onClick={() => ejecutar(() => alternarCierre({ ambito: x.ambito, ref: x.ref, anio: a, mes: m, cerrar: !c }))}
                            className={cx(
                              "flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold ring-1 ring-inset transition",
                              c ? "bg-tinta text-white ring-tinta hover:bg-tinta/85" : "bg-aviso-suave text-aviso ring-aviso/30 hover:bg-aviso/15",
                            )}
                          >
                            {c ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
                            {c ? "Cerrado" : "Por cerrar"}
                          </button>
                          {c?.cerrado_por && <span className="whitespace-nowrap text-xs text-tinta-3">{quien(c.cerrado_por)}, {dia(c.cerrado_en)}</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Paginacion estado={pag} nombre="meses" />
    </div>
  );
}
