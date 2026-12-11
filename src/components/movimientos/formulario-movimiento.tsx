"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  ArrowDownRight, ArrowRightLeft, ArrowUpRight, Banknote, CircleAlert, CreditCard, Info, LoaderCircle,
  Smartphone, Wallet, X,
} from "lucide-react";
import { guardarMovimiento } from "@/app/(app)/movimientos/actions";
import { avisar } from "@/components/avisos";
import type { Categoria, Cuenta, MedioPago, Movimiento, Negocio, TipoMovimiento, Flujo } from "@/lib/tipos";
import { cx, soles } from "@/lib/utils";

export interface ContextoFormulario {
  flujo: Flujo;
  negocios: Negocio[];
  cuentasOrigen: Cuenta[];
  cuentasDestino: Cuenta[];
  categorias: Categoria[];
  tasaComision: number;
  negocioPorDefecto: number | null;
  cuentaPorDefecto: number | null;
  hoy: string;
  tipos: TipoMovimiento[];
}

const ETIQUETA_TIPO: Record<TipoMovimiento, { texto: string; icono: typeof ArrowUpRight; activo: string }> = {
  ingreso: { texto: "Ingreso", icono: ArrowUpRight, activo: "bg-exito text-white" },
  egreso: { texto: "Egreso", icono: ArrowDownRight, activo: "bg-peligro text-white" },
  transferencia: { texto: "Transferencia", icono: ArrowRightLeft, activo: "bg-info text-white" },
};

const MEDIOS: { valor: MedioPago; texto: string; icono: typeof Banknote }[] = [
  { valor: "efectivo", texto: "Efectivo", icono: Banknote },
  { valor: "tarjeta", texto: "Tarjeta", icono: CreditCard },
  { valor: "yape", texto: "Yape", icono: Smartphone },
  { valor: "transferencia", texto: "Depósito", icono: Wallet },
];

const campo =
  "h-11 w-full rounded-xl border border-borde-fuerte bg-white px-3.5 text-[15px] text-tinta outline-none transition placeholder:text-tinta-3 focus:border-primario focus:ring-4 focus:ring-primario/15 disabled:bg-superficie-2 disabled:text-tinta-3";
const etiqueta = "mb-1.5 block text-sm font-medium text-tinta";

interface Props {
  ctx: ContextoFormulario;
  movimiento?: Movimiento | null;
  tipoInicial?: TipoMovimiento;
  onCerrar: () => void;
}

export function FormularioMovimiento({ ctx, movimiento, tipoInicial, onCerrar }: Props) {
  const editando = Boolean(movimiento);
  const subInicial = movimiento?.subcategoria_id ?? null;
  const catInicial = subInicial ? ctx.categorias.find((c) => c.subcategorias.some((s) => s.id === subInicial))?.id ?? null : null;

  const [tipo, setTipo] = useState<TipoMovimiento>(movimiento?.tipo ?? tipoInicial ?? ctx.tipos[0]);
  const [fecha, setFecha] = useState(movimiento?.fecha ?? ctx.hoy);
  const [negocioId, setNegocioId] = useState<number | null>(movimiento?.negocio_id ?? ctx.negocioPorDefecto ?? ctx.negocios[0]?.id ?? null);
  const [cuentaId, setCuentaId] = useState<number | null>(movimiento?.cuenta_id ?? ctx.cuentaPorDefecto ?? ctx.cuentasOrigen[0]?.id ?? null);
  const [destinoId, setDestinoId] = useState<number | null>(movimiento?.cuenta_destino_id ?? null);
  const [categoriaId, setCategoriaId] = useState<number | null>(catInicial);
  const [subId, setSubId] = useState<number | null>(subInicial);
  const [medio, setMedio] = useState<MedioPago>(movimiento?.medio_pago ?? "efectivo");
  const [importe, setImporte] = useState(movimiento ? String(movimiento.importe) : "");
  const [conComision, setConComision] = useState(true);
  const [descripcion, setDescripcion] = useState(movimiento?.descripcion ?? "");
  const [responsable, setResponsable] = useState(movimiento?.responsable ?? "");
  const [comprobante, setComprobante] = useState(movimiento?.comprobante ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const refImporte = useRef<HTMLInputElement>(null);

  const categorias = useMemo(
    () => ctx.categorias.filter((c) => c.tipo === tipo && c.activo),
    [ctx.categorias, tipo],
  );
  const categoria = categorias.find((c) => c.id === categoriaId) ?? null;
  const detalles = categoria?.subcategorias.filter((s) => s.activo || s.id === subId) ?? [];
  const cuenta = ctx.cuentasOrigen.find((c) => c.id === cuentaId);
  const destino = ctx.cuentasDestino.find((c) => c.id === destinoId);
  const montoNum = Number(importe.replace(",", "."));
  const esVenta = ctx.flujo === "mayor" && tipo === "ingreso" && categoria?.nombre === "Ventas";
  const comision = esVenta && medio === "tarjeta" && conComision && montoNum > 0 ? Math.round(montoNum * ctx.tasaComision * 100) / 100 : 0;

  useEffect(() => {
    const cerrarConEsc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", cerrarConEsc);
    return () => window.removeEventListener("keydown", cerrarConEsc);
  }, [onCerrar]);

  function cambiarTipo(t: TipoMovimiento) {
    setTipo(t);
    setCategoriaId(null);
    setSubId(null);
    setError(null);
  }

  function cambiarCategoria(id: number | null) {
    setCategoriaId(id);
    const cat = categorias.find((c) => c.id === id);
    const activos = cat?.subcategorias.filter((s) => s.activo) ?? [];
    setSubId(activos.length === 1 ? activos[0].id : null);
  }

  function guardar(otro: boolean) {
    setError(null);
    if (!negocioId) return setError("Elige el negocio.");
    if (!cuentaId) return setError("Elige la cuenta.");
    if (!(montoNum > 0)) return setError("Ingresa un importe mayor a 0.");

    iniciar(async () => {
      const r = await guardarMovimiento({
        id: movimiento?.id ?? null,
        flujo: ctx.flujo,
        tipo,
        fecha,
        negocio_id: negocioId,
        cuenta_id: cuentaId,
        cuenta_destino_id: tipo === "transferencia" ? destinoId : null,
        subcategoria_id: tipo === "transferencia" ? null : subId,
        medio_pago: ctx.flujo === "mayor" ? medio : "efectivo",
        importe: montoNum,
        con_comision: comision > 0,
        descripcion,
        responsable,
        comprobante,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      avisar(r.mensaje ?? "Guardado.");
      // La tabla tipo Excel resalta la fila recién guardada
      if (r.id) window.dispatchEvent(new CustomEvent("movimiento-guardado", { detail: r.id }));
      if (otro) {
        setImporte("");
        setDescripcion("");
        setComprobante("");
        refImporte.current?.focus();
      } else {
        onCerrar();
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="titulo-mov">
      <div className="absolute inset-0 bg-tinta/40 backdrop-blur-[2px]" onClick={onCerrar} />
      <div className="relative flex h-full w-full max-w-[520px] flex-col bg-superficie shadow-flotante animar-deslizar">
        <header className="flex items-center justify-between border-b border-borde px-6 py-4">
          <div>
            <h2 id="titulo-mov" className="text-lg font-semibold text-tinta">
              {editando ? "Editar movimiento" : "Nuevo movimiento"}
            </h2>
            <p className="text-sm text-tinta-3">{ctx.flujo === "mayor" ? "Flujo mayor" : "Flujo menor · caja chica"}</p>
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="grid size-9 place-items-center rounded-lg text-tinta-3 hover:bg-fondo hover:text-tinta">
            <X className="size-5" />
          </button>
        </header>

        <form
          className="desplazable flex-1 space-y-5 overflow-y-auto px-6 py-5"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(false);
          }}
        >
          {/* Tipo */}
          {ctx.tipos.length > 1 && (
            <div className="grid gap-1 rounded-xl bg-fondo p-1" style={{ gridTemplateColumns: `repeat(${ctx.tipos.length}, 1fr)` }} role="radiogroup" aria-label="Tipo de movimiento">
              {ctx.tipos.map((t) => {
                const conf = ETIQUETA_TIPO[t];
                const activo = tipo === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    disabled={editando}
                    onClick={() => cambiarTipo(t)}
                    className={cx(
                      "flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition disabled:cursor-not-allowed",
                      activo ? conf.activo + " shadow-tarjeta" : "text-tinta-2 hover:bg-superficie",
                    )}
                  >
                    <conf.icono className="size-4" aria-hidden />
                    {t === "transferencia" && ctx.flujo === "mayor" ? "Traslado / entrega" : conf.texto}
                  </button>
                );
              })}
            </div>
          )}

          {/* Importe primero: es lo más importante */}
          <div>
            <label htmlFor="importe" className={etiqueta}>Importe</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-tinta-3">
                {cuenta?.moneda === "USD" ? "US$" : "S/"}
              </span>
              <input
                ref={refImporte}
                id="importe"
                inputMode="decimal"
                autoFocus
                autoComplete="off"
                value={importe}
                onChange={(e) => setImporte(e.target.value.replace(/[^0-9.,]/g, ""))}
                placeholder="0.00"
                className={cx(campo, "cifra h-14 pl-14 text-2xl font-semibold")}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fecha" className={etiqueta}>Fecha</label>
              <input id="fecha" type="date" value={fecha} max="2100-12-31" onChange={(e) => setFecha(e.target.value)} className={campo} />
            </div>
            <div>
              <label htmlFor="cuenta" className={etiqueta}>{tipo === "transferencia" ? "Sale de" : ctx.flujo === "menor" ? "Caja" : "Cuenta"}</label>
              <select
                id="cuenta"
                value={cuentaId ?? ""}
                disabled={ctx.cuentasOrigen.length === 1}
                onChange={(e) => setCuentaId(Number(e.target.value) || null)}
                className={campo}
              >
                {ctx.cuentasOrigen.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Negocio */}
          <fieldset>
            <legend className={etiqueta}>Negocio</legend>
            <div className="grid grid-cols-3 gap-2">
              {ctx.negocios.map((n) => {
                const activo = negocioId === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setNegocioId(n.id)}
                    className={cx(
                      "flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[13px] font-medium leading-tight transition",
                      activo ? "border-primario bg-primario-suave text-tinta ring-2 ring-primario/20" : "border-borde-fuerte text-tinta-2 hover:bg-superficie-2",
                    )}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: n.color }} aria-hidden />
                    {n.nombre.replace("Restaurante ", "").replace("Restobar ", "")}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {tipo === "transferencia" ? (
            <div>
              <label htmlFor="destino" className={etiqueta}>Va a</label>
              <select id="destino" value={destinoId ?? ""} onChange={(e) => setDestinoId(Number(e.target.value) || null)} className={campo}>
                <option value="">Elige la cuenta o caja de destino…</option>
                <optgroup label="Cajas menores (entregas)">
                  {ctx.cuentasDestino.filter((c) => c.tipo === "caja_menor").map((c) => (
                    <option key={c.id} value={c.id} disabled={c.id === cuentaId}>{c.nombre}</option>
                  ))}
                </optgroup>
                <optgroup label="Efectivo y bancos">
                  {ctx.cuentasDestino.filter((c) => c.tipo !== "caja_menor").map((c) => (
                    <option key={c.id} value={c.id} disabled={c.id === cuentaId}>{c.nombre}</option>
                  ))}
                </optgroup>
              </select>
              {destino?.tipo === "caja_menor" && destino.responsable_id && (
                <p className="mt-2 flex gap-2 rounded-xl bg-info-suave px-3 py-2 text-[13px] text-info">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Aparecerá en la caja como “por confirmar”. Suma a la caja cuando la responsable confirme que lo recibió.
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="concepto" className={etiqueta}>Concepto</label>
                <select id="concepto" value={categoriaId ?? ""} onChange={(e) => cambiarCategoria(Number(e.target.value) || null)} className={campo}>
                  <option value="">Elige…</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="detalle" className={etiqueta}>Detalle</label>
                <select
                  id="detalle"
                  value={subId ?? ""}
                  disabled={!categoria}
                  onChange={(e) => setSubId(Number(e.target.value) || null)}
                  className={campo}
                >
                  <option value="">{categoria ? "Elige…" : "Primero el concepto"}</option>
                  {detalles.map((s) => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Medio de cobro para ventas del flujo mayor */}
          {esVenta && (
            <fieldset>
              <legend className={etiqueta}>Cómo pagó el cliente</legend>
              <div className="grid grid-cols-4 gap-2">
                {MEDIOS.map((m) => (
                  <button
                    key={m.valor}
                    type="button"
                    aria-pressed={medio === m.valor}
                    onClick={() => setMedio(m.valor)}
                    className={cx(
                      "flex h-14 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-medium transition",
                      medio === m.valor ? "border-primario bg-primario-suave text-primario ring-2 ring-primario/20" : "border-borde-fuerte text-tinta-2 hover:bg-superficie-2",
                    )}
                  >
                    <m.icono className="size-[18px]" aria-hidden />
                    {m.texto}
                  </button>
                ))}
              </div>
              {medio === "tarjeta" && !editando && (
                <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-borde bg-superficie-2 px-3.5 py-3 text-sm">
                  <input type="checkbox" checked={conComision} onChange={(e) => setConComision(e.target.checked)} className="mt-0.5 size-4 accent-primario" />
                  <span>
                    <span className="font-medium text-tinta">Registrar comisión Culqi ({(ctx.tasaComision * 100).toFixed(1)}%)</span>
                    <span className="block text-tinta-3">
                      {comision > 0 ? `Se registra sola: ${soles(comision)} como egreso ligado a esta venta.` : "Se calcula al ingresar el importe."}
                    </span>
                  </span>
                </label>
              )}
            </fieldset>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="responsable" className={etiqueta}>Responsable <span className="font-normal text-tinta-3">(opcional)</span></label>
              <input id="responsable" value={responsable} onChange={(e) => setResponsable(e.target.value)} maxLength={80} placeholder="Quién entrega o recibe" className={campo} />
            </div>
            <div>
              <label htmlFor="comprobante" className={etiqueta}>Comprobante <span className="font-normal text-tinta-3">(opcional)</span></label>
              <input id="comprobante" value={comprobante} onChange={(e) => setComprobante(e.target.value)} maxLength={40} placeholder="E-6329, I-4698…" className={campo} />
            </div>
          </div>

          <div>
            <label htmlFor="descripcion" className={etiqueta}>Descripción <span className="font-normal text-tinta-3">(opcional)</span></label>
            <textarea
              id="descripcion"
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              maxLength={300}
              placeholder="Proveedor, motivo u observación"
              className={cx(campo, "h-auto py-2.5")}
            />
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-peligro-suave px-3.5 py-2.5 text-sm text-peligro">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <button type="submit" className="hidden" />
        </form>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-borde bg-superficie-2 px-6 py-4">
          <button type="button" onClick={onCerrar} className="h-11 rounded-xl px-4 text-sm font-semibold text-tinta-2 hover:bg-fondo">
            Cancelar
          </button>
          {!editando && (
            <button
              type="button"
              disabled={guardando}
              onClick={() => guardar(true)}
              className="h-11 rounded-xl border border-borde-fuerte bg-superficie px-4 text-sm font-semibold text-tinta hover:bg-fondo disabled:opacity-60"
            >
              Guardar y otro
            </button>
          )}
          <button
            type="button"
            disabled={guardando}
            onClick={() => guardar(false)}
            className="flex h-11 items-center gap-2 rounded-xl bg-primario px-5 text-sm font-semibold text-white shadow-tarjeta hover:bg-primario-oscuro disabled:opacity-60"
          >
            {guardando && <LoaderCircle className="size-4 animate-spin" />}
            {editando ? "Guardar cambios" : "Guardar"}
          </button>
        </footer>
      </div>
    </div>
  );
}
