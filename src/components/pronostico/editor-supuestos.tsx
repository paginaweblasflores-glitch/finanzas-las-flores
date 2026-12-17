"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { crearPronostico, guardarSupuestos } from "@/app/(app)/pronostico-contable/actions";
import { avisar } from "@/components/avisos";
import { SeccionPlegable } from "@/components/plegable";
import { claseBoton } from "@/components/ui";
import type { Supuestos } from "@/lib/pronostico";
import { cx, fechaHora, MESES, MESES_CORTOS } from "@/lib/utils";

/** Número escrito con comas de miles o punto decimal; vacío = 0. */
const leer = (t: string) => {
  const n = Number(t.replace(/,/g, "").trim() || 0);
  return Number.isFinite(n) ? n : NaN;
};
const texto = (n: number) => String(Math.round(n * 1e6) / 1e6);
const pctTexto = (n: number) => texto(n * 100);

type Tasa = "igv_ventas" | "coef_renta" | "compras_ventas" | "igv_compras" | "prop_gravada" | "incremento" | "grati" | "cts" | "bonificacion" | "igv_servicios";
type Monto = "planilla_mensual" | "essalud" | "alquiler" | "servicios" | "credito_inicial" | "caja_inicial";
const TASAS: Tasa[] = ["igv_ventas", "coef_renta", "compras_ventas", "igv_compras", "prop_gravada", "incremento", "grati", "cts", "bonificacion", "igv_servicios"];
const MONTOS: Monto[] = ["planilla_mensual", "essalud", "alquiler", "servicios", "credito_inicial", "caja_inicial"];

/** Gerencia: los supuestos del año. Al guardar, todo el pronóstico se vuelve a calcular. */
export function EditorSupuestos({ negocio, anio, supuestos, actualizadoEn }: { negocio: number; anio: number; supuestos: Supuestos; actualizadoEn: string | null }) {
  const inicial = () => ({
    ventas: supuestos.ventas.map(texto),
    tasas: Object.fromEntries(TASAS.map((k) => [k, pctTexto(supuestos[k])])) as Record<Tasa, string>,
    montos: Object.fromEntries(MONTOS.map((k) => [k, texto(supuestos[k])])) as Record<Monto, string>,
    productos: supuestos.productos.map((p) => ({ nombre: p.nombre, cantidad: texto(p.cantidad), precio: texto(p.precio) })),
    meses_altos: supuestos.meses_altos, meses_cts: supuestos.meses_cts, meses_grati: supuestos.meses_grati,
  });
  const [f, setF] = useState(inicial);
  const [guardando, iniciar] = useTransition();

  const guardar = () => {
    const tasas = Object.fromEntries(TASAS.map((k) => [k, leer(f.tasas[k]) / 100]));
    const montos = Object.fromEntries(MONTOS.map((k) => [k, leer(f.montos[k])]));
    const datos: Supuestos = {
      ...(tasas as Record<Tasa, number>), ...(montos as Record<Monto, number>),
      ventas: f.ventas.map(leer),
      productos: f.productos.filter((p) => p.nombre.trim()).map((p) => ({ nombre: p.nombre.trim(), cantidad: leer(p.cantidad), precio: leer(p.precio) })),
      meses_altos: f.meses_altos, meses_cts: f.meses_cts, meses_grati: f.meses_grati,
    };
    const numeros = [...datos.ventas, ...Object.values(tasas), ...Object.values(montos), ...datos.productos.flatMap((p) => [p.cantidad, p.precio])];
    if (numeros.some((n) => Number.isNaN(n))) return avisar("Hay una celda con texto: escriba solo números, por ejemplo 1,250.50.", "error");
    iniciar(async () => {
      const r = await guardarSupuestos({ negocio, anio, supuestos: datos });
      avisar(r.ok ? (r.mensaje ?? "Guardado.") : r.error, r.ok ? "exito" : "error");
    });
  };

  const tasa = (k: Tasa, etiqueta: string) => (
    <Campo etiqueta={etiqueta} sufijo="%"><input aria-label={`${etiqueta} (%)`} inputMode="decimal" value={f.tasas[k]} onChange={(e) => setF({ ...f, tasas: { ...f.tasas, [k]: e.target.value } })} className={entrada} /></Campo>
  );
  const montoCampo = (k: Monto, etiqueta: string) => (
    <Campo etiqueta={etiqueta} prefijo="S/"><input aria-label={etiqueta} inputMode="decimal" value={f.montos[k]} onChange={(e) => setF({ ...f, montos: { ...f.montos, [k]: e.target.value } })} className={entrada} /></Campo>
  );
  const meses = (k: "meses_altos" | "meses_cts" | "meses_grati", etiqueta: string) => (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-tinta-2">{etiqueta}</legend>
      <div className="flex flex-wrap gap-1">
        {MESES_CORTOS.map((m, i) => {
          const activo = f[k].includes(i + 1);
          return (
            <button key={m} type="button" aria-pressed={activo} onClick={() => setF({ ...f, [k]: activo ? f[k].filter((x) => x !== i + 1) : [...f[k], i + 1].sort((a, b) => a - b) })}
              className={cx("h-7 rounded-md px-2 text-xs font-semibold transition", activo ? "bg-primario text-white" : "bg-fondo text-tinta-2 hover:text-tinta")}>
              {m}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <SeccionPlegable titulo="Supuestos del pronóstico" descripcion={`Gerencia · ${anio}${actualizadoEn ? ` · actualizado ${fechaHora(actualizadoEn)}` : ""}`}>
      <div className="space-y-6 px-5 pb-5">
        <Grupo titulo="Ventas con IGV por mes">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            {MESES.map((m, i) => (
              <Campo key={m} etiqueta={m} prefijo="S/">
                <input aria-label={`Ventas de ${m.toLowerCase()}`} inputMode="decimal" value={f.ventas[i]} onChange={(e) => setF({ ...f, ventas: f.ventas.map((v, j) => (j === i ? e.target.value : v)) })} className={entrada} />
              </Campo>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{tasa("igv_ventas", "IGV de ventas")}{tasa("coef_renta", "Coeficiente de renta")}</div>
        </Grupo>

        <Grupo titulo="Liquidaciones de compra">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead><tr className="text-left text-xs font-semibold text-tinta-2"><th className="pb-1.5">Producto</th><th className="pb-1.5">Cantidad al mes</th><th className="pb-1.5">Precio unitario (S/)</th><th className="w-10" /></tr></thead>
              <tbody>
                {f.productos.map((p, i) => {
                  const cambiar = (k: "nombre" | "cantidad" | "precio", v: string) => setF({ ...f, productos: f.productos.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
                  return (
                    <tr key={i}>
                      <td className="py-1 pr-2"><input aria-label={`Producto ${i + 1}`} value={p.nombre} onChange={(e) => cambiar("nombre", e.target.value)} className={entrada} /></td>
                      <td className="py-1 pr-2"><input aria-label={`Cantidad de ${p.nombre}`} inputMode="decimal" value={p.cantidad} onChange={(e) => cambiar("cantidad", e.target.value)} className={entrada} /></td>
                      <td className="py-1 pr-2"><input aria-label={`Precio de ${p.nombre}`} inputMode="decimal" value={p.precio} onChange={(e) => cambiar("precio", e.target.value)} className={entrada} /></td>
                      <td className="py-1"><button type="button" aria-label={`Quitar ${p.nombre}`} onClick={() => setF({ ...f, productos: f.productos.filter((_, j) => j !== i) })} className={claseBoton("icono")}><Trash2 className="size-4" aria-hidden /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => setF({ ...f, productos: [...f.productos, { nombre: "", cantidad: "0", precio: "0" }] })} className={claseBoton("fantasma", "mt-1")}>
            <Plus className="size-4" aria-hidden /> Agregar producto
          </button>
          <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">{tasa("incremento", "Aumento en meses altos")}{meses("meses_altos", "Meses altos")}</div>
        </Grupo>

        <Grupo titulo="Compras">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{tasa("compras_ventas", "Compras / ventas sin IGV")}{tasa("prop_gravada", "Parte con factura")}{tasa("igv_compras", "IGV de compras")}</div>
        </Grupo>

        <Grupo titulo="Recursos humanos">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{montoCampo("planilla_mensual", "Planilla mensual")}{montoCampo("essalud", "EsSalud mensual")}{tasa("grati", "Gratificación / sueldo")}{tasa("cts", "CTS por semestre")}{tasa("bonificacion", "Bonificación extraordinaria")}</div>
          <div className="mt-3 grid gap-4 lg:grid-cols-2">{meses("meses_cts", "Meses de CTS")}{meses("meses_grati", "Meses de gratificación")}</div>
        </Grupo>

        <Grupo titulo="Gastos, IGV y caja">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{montoCampo("alquiler", "Alquiler mensual")}{montoCampo("servicios", "Servicios con IGV")}{tasa("igv_servicios", "IGV de servicios")}{montoCampo("credito_inicial", "Crédito fiscal inicial")}{montoCampo("caja_inicial", "Caja inicial")}</div>
        </Grupo>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-borde pt-4">
          <button type="button" disabled={guardando} onClick={() => setF(inicial())} className={claseBoton("secundario")}>Deshacer cambios</button>
          <button type="button" disabled={guardando} onClick={guardar} className={claseBoton("primario")}><Save className="size-4" aria-hidden /> {guardando ? "Guardando…" : "Guardar y recalcular"}</button>
        </div>
      </div>
    </SeccionPlegable>
  );
}

const entrada = "cifra h-9 w-full rounded-lg border border-borde-fuerte bg-white px-2.5 text-sm text-tinta outline-none focus:border-primario focus:ring-2 focus:ring-primario/20";

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-tinta-3">{titulo}</h3>
      {children}
    </section>
  );
}

function Campo({ etiqueta, prefijo, sufijo, children }: { etiqueta: string; prefijo?: string; sufijo?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-tinta-2">{etiqueta}</span>
      <span className="flex items-center gap-1.5">
        {prefijo && <span className="text-xs text-tinta-3">{prefijo}</span>}
        {children}
        {sufijo && <span className="text-xs text-tinta-3">{sufijo}</span>}
      </span>
    </label>
  );
}

/** Gerencia crea el pronóstico de un año que aún no lo tiene. */
export function BotonCrearPronostico({ negocio, anio }: { negocio: number; anio: number }) {
  const [creando, iniciar] = useTransition();
  return (
    <button type="button" disabled={creando} className={claseBoton("primario")}
      onClick={() => iniciar(async () => { const r = await crearPronostico({ negocio, anio }); avisar(r.ok ? (r.mensaje ?? "Creado.") : r.error, r.ok ? "exito" : "error"); })}>
      <Plus className="size-4" aria-hidden /> {creando ? "Creando…" : `Crear pronóstico ${anio}`}
    </button>
  );
}
