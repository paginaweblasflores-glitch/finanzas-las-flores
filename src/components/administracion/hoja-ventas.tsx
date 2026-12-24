"use client";

import { guardarMeta, guardarVenta } from "@/app/(app)/administracion/actions";
import type { MesVentas } from "@/lib/administracion";
import { cx, MESES, monto, porcentaje } from "@/lib/utils";
import { SeccionPlegable } from "@/components/plegable";
import { BarraGuardar } from "./barra-guardar";
import { CeldaNumero } from "./celda-numero";
import { EncabezadoPunto, NuevoPunto } from "./columnas-ventas";
import { PestanasMeses } from "./pestanas-meses";

const CABECERA = "bg-[#0d3b42] text-white";
const AYUDA: [string, string][] = [
  ["Registrar o cambiar", "Clic en la celda, escriba y presione Enter o Guardar. También se guarda al pasar a otra celda."],
  ["Se equivocó", "Esc antes de guardar. Después de guardar, presione Deshacer en la barra de abajo."],
  ["Borrar una venta", "Clic en la celda, borre el número y presione Enter."],
  ["Columnas", "Pase el mouse por el título: los tres puntos cambian el nombre o la quitan, y el + agrega otra."],
  ["Mes cerrado", "Doble clic en la celda y la contraseña que entrega gerencia."],
];
const borde = "border-b border-r border-[#b5b5b5]";
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "—" : monto(v));

/** La hoja «VENTAS POR DIA» de administración: un mes, una fila por día y una columna por punto de venta. */
export function HojaVentas({ datos, periodo, hoy, anios, empresa, nombreEmpresa, registra, cerrado }: {
  datos: MesVentas;
  periodo: string;
  hoy: string;
  anios: number[];
  /** Código de la empresa en la dirección (solo gerencia elige). */
  empresa?: string;
  nombreEmpresa: string;
  /** Administración (registra); gerencia solo consulta. */
  registra: boolean;
  cerrado: boolean;
}) {
  const editable = registra;
  /** Mes cerrado: cada celda se corrige con doble clic y la clave. */
  const conClave = registra && cerrado;
  /** Crear, renombrar y quitar columnas: solo administración y en el mes en curso. */
  const gestiona = registra && !cerrado;
  const anio = Number(periodo.slice(0, 4));
  const mes = Number(periodo.slice(5, 7));
  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  // Mes en curso: los días llegan solo hasta hoy (cada día aparece su fila); un mes cerrado se ve completo
  const dias = Array.from({ length: diasMes }, (_, i) => `${periodo}-${String(i + 1).padStart(2, "0")}`).filter((f) => f <= hoy);
  const { puntos, ventas, metas } = datos;
  /** Primer día sin ninguna venta registrada: la fila de registro, en verde como en el flujo mayor. */
  const pendiente = registra && !cerrado ? dias.find((f) => !puntos.some((p) => ventas[f]?.[p.id])) : undefined;

  const deDia = (f: string) => puntos.reduce((s, p) => s + (ventas[f]?.[p.id] ?? 0), 0);
  const total = (id: number) => dias.reduce((s, f) => s + (ventas[f]?.[id] ?? 0), 0);
  const conVenta = (id: number) => dias.filter((f) => (ventas[f]?.[id] ?? 0) > 0).length;
  const totalMes = dias.reduce((s, f) => s + deDia(f), 0);

  // Días del mes que ya pasaron: la meta a la fecha es la parte proporcional de la mensual
  const transcurridos = periodo < hoy.slice(0, 7) ? diasMes : periodo > hoy.slice(0, 7) ? 0 : Number(hoy.slice(8, 10));
  const avance = transcurridos / diasMes;
  const metaTotal = puntos.reduce((s, p) => s + (metas[p.id] ?? 0), 0);
  const id = (f: string, p: number) => `venta-${f}-${p}`;

  const hojaDia = (
        <div className="desplazable overflow-x-auto">
          <table aria-label={`Ventas por día, ${MESES[mes - 1]} ${anio}`} className="w-full min-w-[640px] border-separate border-spacing-0 text-[12.5px] uppercase text-[#1b1b1b]" style={{ tableLayout: "fixed" }}>
            <colgroup>
              <col style={{ width: 112 }} />
              {puntos.map((p) => <col key={p.id} style={{ width: 140 }} />)}
              <col style={{ width: 140 }} />
            </colgroup>
            <thead className="sticky top-0 z-10">
              <tr>
                <th colSpan={puntos.length + 2} className={cx(borde, CABECERA, "h-8 text-center text-[13px] font-bold tracking-wide")}>VENTAS POR DIA {nombreEmpresa}</th>
              </tr>
              <tr>
                <th scope="col" className={cx(borde, CABECERA, "h-9 px-1.5 font-bold")}>{MESES[mes - 1].toUpperCase()}</th>
                {puntos.map((p) => <th key={p.id} scope="col" className={cx(borde, CABECERA, "h-9 p-0 text-center font-bold")}><EncabezadoPunto punto={p} gestiona={gestiona} /></th>)}
                <th scope="col" className={cx(borde, "group/col relative bg-[#17616b] px-1.5 text-center font-bold text-white")}>
                  TOTAL DEL DÍA
                  {gestiona && <NuevoPunto />}
                </th>
              </tr>
            </thead>
            <tbody>
              {dias.map((f, i) => {
                const registro = f === pendiente;
                const marca = registro && "border-t-2 border-t-[#1a7f43] bg-[#eaf5ee]";
                return (
                  <tr key={f}>
                    <th scope="row" className={cx(borde, "h-[30px] px-1.5 text-left font-medium", registro ? marca : "bg-[#fafafa]")}>{`${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`}</th>
                    {puntos.map((p) => (
                      <td key={p.id} className={cx(borde, "h-[30px] p-0", marca)}>
                        {editable ? (
                          <CeldaNumero id={id(f, p.id)} abajo={dias[i + 1] ? id(dias[i + 1], p.id) : undefined} valor={ventas[f]?.[p.id] ?? null} conClave={conClave}
                            etiqueta={`${p.nombre}, ${f}`} guardar={(texto, clave) => guardarVenta({ puntoId: p.id, fecha: f, importe: texto, clave })} />
                        ) : <span className="cifra block px-1.5 text-right">{ventas[f]?.[p.id] ? monto(ventas[f][p.id]) : ""}</span>}
                      </td>
                    ))}
                    <td className={cx(borde, "cifra bg-[#e4f0f1] px-1.5 text-right font-semibold", registro && "border-t-2 border-t-[#1a7f43]")}>{deDia(f) ? monto(deDia(f)) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="sticky bottom-0 z-10 font-bold">
              <tr>
                <th scope="row" className={cx(borde, CABECERA, "h-8 px-1.5 text-left")}>TOTAL</th>
                {puntos.map((p) => <td key={p.id} className={cx(borde, CABECERA, "cifra px-1.5 text-right")}>{cifra(total(p.id))}</td>)}
                <td className={cx(borde, "cifra bg-[#17616b] px-1.5 text-right text-white")}>{cifra(totalMes)}</td>
              </tr>
              <tr className="font-medium">
                <th scope="row" className={cx(borde, "h-7 bg-[#f3f3f3] px-1.5 text-left")}>DÍAS</th>
                {puntos.map((p) => <td key={p.id} className={cx(borde, "cifra bg-[#f3f3f3] px-1.5 text-right")}>{conVenta(p.id)}</td>)}
                <td className={cx(borde, "bg-[#f3f3f3]")} />
              </tr>
            </tfoot>
          </table>
        </div>
  );
  const control = (
    <>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#b5b5b5] px-4 py-2.5">
          <h2 className="text-sm font-bold uppercase text-tinta">Control de metas de {MESES[mes - 1]} {anio}</h2>
          <p className="text-xs text-tinta-3">
            Día {transcurridos} de {diasMes}
          </p>
        </div>
        <div className="desplazable overflow-x-auto">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-[12.5px] uppercase">
            <thead>
              <tr className={CABECERA}>
                {["Punto de venta", "Venta al día", "Meta a la fecha", "Meta mensual", "Cumplimiento", "Falta para la meta"].map((t, i) => (
                  <th key={t} scope="col" className={cx(borde, "h-9 px-2 font-bold", i ? "text-right" : "text-left")}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {puntos.map((p) => {
                const v = total(p.id);
                const meta = metas[p.id] ?? 0;
                const cumple = meta ? v / meta : null;
                const aTiempo = cumple === null || cumple >= avance;
                return (
                  <tr key={p.id}>
                    <th scope="row" className={cx(borde, "h-[30px] px-2 text-left font-semibold")}>{p.nombre}</th>
                    <td className={cx(borde, "cifra px-2 text-right")}>{cifra(v)}</td>
                    <td className={cx(borde, "cifra px-2 text-right")}>{cifra(meta * avance)}</td>
                    <td className={cx(borde, "h-[30px] p-0")}>
                      {editable
                        ? <CeldaNumero id={`meta-${p.id}`} valor={metas[p.id] ?? null} etiqueta={`Meta mensual de ${p.nombre}`} conClave={conClave} guardar={(texto, clave) => guardarMeta({ puntoId: p.id, anio, mes, meta: texto, clave })} className="px-2" />
                        : <span className="cifra block px-2 text-right">{cifra(meta)}</span>}
                    </td>
                    <td className={cx(borde, "cifra px-2 text-right font-semibold", !aTiempo && "text-peligro")}>{cumple === null ? "Sin meta" : porcentaje(cumple)}</td>
                    <td className={cx(borde, "cifra px-2 text-right", meta > 0 && v >= meta && "font-semibold text-exito")}>{!meta ? "—" : v >= meta ? "Cumplida" : cifra(meta - v)}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="font-bold">
              <tr className="bg-[#f3f3f3]">
                <th scope="row" className={cx(borde, "h-8 px-2 text-left")}>Total</th>
                <td className={cx(borde, "cifra px-2 text-right")}>{cifra(totalMes)}</td>
                <td className={cx(borde, "cifra px-2 text-right")}>{cifra(metaTotal * avance)}</td>
                <td className={cx(borde, "cifra px-2 text-right")}>{cifra(metaTotal)}</td>
                <td className={cx(borde, "cifra px-2 text-right")}>{metaTotal ? porcentaje(totalMes / metaTotal) : "—"}</td>
                <td className={cx(borde, "cifra px-2 text-right")}>{metaTotal ? cifra(Math.max(0, metaTotal - totalMes)) : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
    </>
  );
  const tarjeta = "overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta";

  // Gerencia: primero el control de metas; el detalle día por día, a un clic
  if (!registra) {
    return (
      <div className="space-y-4">
        <div className={tarjeta}>
          {control}
          <PestanasMeses periodo={periodo} anios={anios} ruta="/ventas" empresa={empresa} />
        </div>
        <SeccionPlegable titulo={`Ventas por día de ${nombreEmpresa}`} descripcion={`${MESES[mes - 1]} ${anio}, total S/ ${monto(totalMes)}`}>
          {hojaDia}
        </SeccionPlegable>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={tarjeta}>
        {hojaDia}
        <PestanasMeses periodo={periodo} anios={anios} ruta="/ventas" empresa={empresa} />
      </div>
      {/* Control de metas: el cuadro que va debajo de cada mes en el Excel */}
      <div className={tarjeta}>{control}</div>
      <BarraGuardar temas={AYUDA} />
    </div>
  );
}
