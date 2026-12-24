"use client";

import { Copy, Plus, Trash2 } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { agregarColaborador, cambiarPlanilla, copiarMesAnterior, quitarColaborador } from "@/app/(app)/administracion/actions";
import { avisar } from "@/components/avisos";
import { DialogoConfirmar } from "@/components/dialogo-confirmar";
import { claseBoton } from "@/components/ui";
import type { Personal } from "@/lib/administracion";
import { AREAS, calcular, NOMBRE_AREA, NOMBRE_TIPO, TIPOS_PAGO, type Area, type CampoNumero, type FilaPlanilla } from "@/lib/planilla";
import type { ResultadoAccion } from "@/lib/tipos";
import { cx, MESES, monto } from "@/lib/utils";
import { marcarCorrido } from "@/lib/use-corrido";
import { SeccionPlegable } from "@/components/plegable";
import { BarraGuardar, conBarra, marcarEscritura } from "./barra-guardar";
import { CeldaNumero, useClaveCelda } from "./celda-numero";
import { PestanasMeses } from "./pestanas-meses";

const borde = "border-b border-r border-[#b5b5b5]";
const cifra = (v: number) => (Math.abs(v) < 0.005 ? "" : monto(v));

type Columna =
  | { tipo: "texto"; campo: "cargo" | "colaborador" | "horario" | "dia_descanso"; titulo: string; ancho: number }
  | { tipo: "pago"; titulo: string; ancho: number }
  | { tipo: "numero"; campo: CampoNumero; titulo: string; ancho: number; decimales?: number }
  | { tipo: "calculo"; titulo: string; ancho: number; valor: (f: FilaPlanilla) => number; fuerte?: boolean };

/**
 * Grupos de columnas: primero la planilla (columna fija), luego cargo, nombre y qué se le paga, como pidió gerencia;
 * después cálculo, días, bonos, pago, descuentos y sueldo a pagar, como en su Excel.
 */
export const GRUPOS: { titulo: string; color: string; columnas: Columna[] }[] = [
  { titulo: "COLABORADOR", color: "bg-[#0d3b42] text-white", columnas: [
    { tipo: "texto", campo: "cargo", titulo: "CARGO", ancho: 130 },
    { tipo: "texto", campo: "colaborador", titulo: "COLABORADOR", ancho: 230 },
    { tipo: "pago", titulo: "QUÉ SE PAGA", ancho: 124 },
    { tipo: "texto", campo: "horario", titulo: "HORARIO", ancho: 120 },
    { tipo: "texto", campo: "dia_descanso", titulo: "DÍA DESCANSO", ancho: 96 },
  ] },
  { titulo: "SUELDO", color: "bg-[#bfe0dc] text-black", columnas: [
    { tipo: "numero", campo: "sueldo_mensual", titulo: "SUELDO MENSUAL", ancho: 100 },
    { tipo: "numero", campo: "horas_dia", titulo: "HORAS X DÍA", ancho: 64 },
    { tipo: "calculo", titulo: "SUELDO X DÍA", ancho: 84, valor: (f) => calcular(f).porDia },
    { tipo: "calculo", titulo: "PAGO HORA", ancho: 74, valor: (f) => calcular(f).porHora },
  ] },
  { titulo: "DÍAS", color: "bg-[#f7dc8d] text-black", columnas: [
    { tipo: "numero", campo: "dias_trabajados", titulo: "DÍAS TRABAJ.", ancho: 74, decimales: 4 },
    { tipo: "numero", campo: "dias_descanso", titulo: "DÍAS DESCANSO", ancho: 74 },
    { tipo: "numero", campo: "feriados", titulo: "FERIADOS", ancho: 70 },
  ] },
  { titulo: "BONIFICACIONES", color: "bg-[#dccff5] text-black", columnas: [
    { tipo: "numero", campo: "vacaciones", titulo: "VACACIONES", ancho: 86 },
    { tipo: "numero", campo: "cumpleanos", titulo: "CUMPLEAÑOS", ancho: 86 },
    { tipo: "numero", campo: "otros", titulo: "OTROS / COMISIÓN", ancho: 92 },
    { tipo: "numero", campo: "pago_fijo", titulo: "PAGO FIJO", ancho: 84 },
  ] },
  { titulo: "PAGO", color: "bg-[#0d3b42] text-white", columnas: [
    { tipo: "calculo", titulo: "PAGO", ancho: 96, valor: (f) => calcular(f).pago, fuerte: true },
  ] },
  { titulo: "DESCUENTOS", color: "bg-[#f9d9c4] text-black", columnas: [
    { tipo: "numero", campo: "adelanto", titulo: "ADELANTO", ancho: 84 },
    { tipo: "numero", campo: "buena_salud", titulo: "BUENA SALUD", ancho: 74 },
    { tipo: "numero", campo: "inventario", titulo: "INVENTARIO", ancho: 80 },
    { tipo: "numero", campo: "desc_planilla", titulo: "DESC. X PLANILLA", ancho: 84 },
    { tipo: "numero", campo: "faltas", titulo: "FALTAS", ancho: 74 },
    { tipo: "numero", campo: "tardanza_min", titulo: "T/A (MIN)", ancho: 62 },
    { tipo: "numero", campo: "factor_tardanza", titulo: "FACTOR T/A", ancho: 58, decimales: 4 },
    { tipo: "calculo", titulo: "PRECIO X T/A", ancho: 80, valor: (f) => calcular(f).tardanza },
    { tipo: "numero", campo: "otros_desc", titulo: "OTROS DESC.", ancho: 80 },
    { tipo: "calculo", titulo: "TOTAL DESC.", ancho: 88, valor: (f) => calcular(f).descuentos },
  ] },
  { titulo: "NETO", color: "bg-[#17616b] text-white", columnas: [
    { tipo: "calculo", titulo: "SUELDO A PAGAR", ancho: 104, valor: (f) => calcular(f).neto, fuerte: true },
  ] },
];
const COLUMNAS = GRUPOS.flatMap((g) => g.columnas);

/** Sumas de la planilla: pago, descuentos y neto. */
const sumar = (filas: FilaPlanilla[]) =>
  filas.reduce((s, f) => { const c = calcular(f); return { pago: s.pago + c.pago, descuentos: s.descuentos + c.descuentos, neto: s.neto + c.neto }; }, { pago: 0, descuentos: 0, neto: 0 });

/**
 * La planilla del mes, ordenada por área (administrativa, producción, ventas y apoyo) como pidió gerencia.
 * Cada fila es un colaborador; los días van en amarillo, las bonificaciones en lila y los descuentos en salmón, como en su Excel,
 * y las que no se escriben se calculan solas con sus mismas fórmulas.
 */
export function HojaPlanilla({ filas, personal = [], periodo, anios, empresa, nombreEmpresa, registra, cerrado }: {
  filas: FilaPlanilla[];
  /** Cargos y nombres de meses anteriores, para sugerirlos al escribir. */
  personal?: Personal[];
  periodo: string;
  anios: number[];
  empresa?: string;
  nombreEmpresa: string;
  /** Administración (registra); gerencia solo consulta. */
  registra: boolean;
  cerrado: boolean;
}) {
  const editable = registra;
  /** Mes cerrado: cada celda se corrige con doble clic y la clave. */
  const conClave = registra && cerrado;
  /** Agregar, copiar y quitar colaboradores: solo en el mes en curso. */
  const gestiona = registra && !cerrado;
  const anio = Number(periodo.slice(0, 4));
  const mes = Number(periodo.slice(5, 7));
  const [area, setArea] = useState<Area | "TODAS">("TODAS");
  const [ocupado, iniciar] = useTransition();
  const [porQuitar, setPorQuitar] = useState<FilaPlanilla | null>(null);
  const visibles = AREAS.filter((a) => area === "TODAS" || a === area);
  const total = sumar(filas);

  const accion = (fn: () => Promise<{ ok: boolean; error?: string; mensaje?: string }>, exito?: string) =>
    iniciar(async () => {
      const r = await fn();
      if (!r.ok) avisar(r.error ?? "No se pudo guardar.", "error");
      else if (r.mensaje ?? exito) avisar((r.mensaje ?? exito)!);
    });

  const idCelda = (id: number, campo: string) => `planilla-${id}-${campo}`;

  const sugerencias = registra && AREAS.map((a) => {
    const deArea = personal.filter((p) => p.area === a);
    return (
      <div key={a} hidden>
        <datalist id={`cargos-${a}`}>{[...new Set(deArea.map((p) => p.cargo).filter(Boolean))].map((c) => <option key={c} value={c} />)}</datalist>
        <datalist id={`nombres-${a}`}>{[...new Set(deArea.map((p) => p.colaborador))].map((c) => <option key={c} value={c} />)}</datalist>
      </div>
    );
  });

  return (
    <div className="space-y-4">
      {sugerencias}
      {/* Resumen por planilla: lo que la gerencia compara con lo pagado en PLANILLA */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[...AREAS.map((a) => ({ a: NOMBRE_AREA[a], f: filas.filter((x) => x.area === a), clave: a as Area | "TODAS" })), { a: "TOTAL", f: filas, clave: "TODAS" as const }].map(({ a, f, clave }) => (
          <button key={a} type="button" onClick={() => setArea(clave)} aria-pressed={area === clave}
            className={cx("rounded-lg border bg-white px-4 py-3 text-left shadow-tarjeta transition hover:border-primario/50",
              area === clave ? "border-primario ring-2 ring-primario/20" : "border-borde-fuerte")}>
            <span className="block text-[11px] font-bold uppercase tracking-wide text-tinta-3">{clave === "TODAS" ? "TOTAL" : `PLANILLA ${a}`} ({f.length} {f.length === 1 ? "persona" : "personas"})</span>
            <span className="cifra mt-1 block text-lg font-bold text-tinta">S/ {monto(sumar(f).neto)}</span>
            <span className="mt-0.5 block text-xs text-tinta-3">Ganado {monto(sumar(f).pago)}</span>
            <span className="block text-xs text-tinta-3">Descuentos {monto(sumar(f).pago - sumar(f).neto)}</span>
          </button>
        ))}
      </div>

      {registra ? (
      <div className="overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b5b5b5] bg-[#f3f3f3] px-3 py-2">
          <p className="text-sm font-bold uppercase text-tinta">Planilla de {MESES[mes - 1]} {anio}, {nombreEmpresa}{area !== "TODAS" && `, ${NOMBRE_AREA[area]}`}</p>
          {gestiona && (
            <div className="flex flex-wrap gap-2">
              {!filas.length && (
                <button type="button" disabled={ocupado} onClick={() => accion(() => copiarMesAnterior({ anio, mes }))} className={claseBoton("secundario", "h-8 px-3 text-xs")}>
                  <Copy className="size-3.5" aria-hidden /> Copiar personal del mes anterior
                </button>
              )}
              <button type="button" disabled={ocupado}
                onClick={() => accion(() => agregarColaborador({ anio, mes, area: area === "TODAS" ? "ADMINISTRATIVA" : area }), "Fila agregada: escriba los datos del colaborador.")}
                className={claseBoton("primario", "h-8 px-3 text-xs")}>
                <Plus className="size-3.5" aria-hidden /> Agregar colaborador{area !== "TODAS" && ` en ${NOMBRE_AREA[area].toLowerCase()}`}
              </button>
            </div>
          )}
        </div>

        <div ref={marcarCorrido} className="desplazable max-h-[70vh] overflow-auto">
          <table aria-label="Planilla del mes" className="border-separate border-spacing-0 text-[12px] uppercase text-[#1b1b1b]" style={{ tableLayout: "fixed", width: COLUMNAS.reduce((s, c) => s + c.ancho, 0) + 40 + 132 + (editable ? 36 : 0) }}>
            <colgroup>
              <col style={{ width: 40 }} />
              <col style={{ width: 132 }} />
              {COLUMNAS.map((c) => <col key={c.titulo} style={{ width: c.ancho }} />)}
              {editable && <col style={{ width: 36 }} />}
            </colgroup>
            <thead className="sticky top-0 z-20">
              <tr>
                <th colSpan={2} className={cx(borde, "fija-oscura fija-fin sticky left-0 z-30 h-7 bg-[#0d3b42] text-white")} />
                {GRUPOS.map((g) => <th key={g.titulo} colSpan={g.columnas.length} className={cx(borde, g.color, "text-center text-[11px] font-bold tracking-wide")}>{g.titulo}</th>)}
                {editable && <th className={cx(borde, "bg-[#0d3b42]")} />}
              </tr>
              <tr>
                <th scope="col" className={cx(borde, "fija-clara sticky left-0 z-30 h-11 bg-[#d6e7ea] px-1 text-center font-bold")}>N°</th>
                <th scope="col" className={cx(borde, "fija-clara fija-fin sticky left-10 z-30 bg-[#d6e7ea] px-1.5 text-left font-bold")}>PLANILLA</th>
                {COLUMNAS.map((c) => (
                  <th key={c.titulo} scope="col" className={cx(borde, "px-1.5 text-[10.5px] font-bold leading-tight", c.tipo === "calculo" ? "bg-[#eaf3f4]" : "bg-[#d6e7ea]", (c.tipo === "numero" || c.tipo === "calculo") && "text-right")}>{c.titulo}</th>
                ))}
                {editable && <th className={cx(borde, "bg-[#d6e7ea]")}><span className="sr-only">Quitar</span></th>}
              </tr>
            </thead>
            {visibles.map((a) => {
              const deArea = filas.filter((f) => f.area === a);
              if (!deArea.length && area === "TODAS") return null;
              const suma = sumar(deArea);
              return (
                <tbody key={a}>
                  <tr>
                    <th colSpan={COLUMNAS.length + 2 + (editable ? 1 : 0)} scope="colgroup" className={cx(borde, "h-8 bg-[#fff2cc] px-2 text-left text-[12.5px] font-bold")}>
                      <span className="sticky left-2">PLANILLA {NOMBRE_AREA[a]} ({deArea.length} {deArea.length === 1 ? "COLABORADOR" : "COLABORADORES"})</span>
                    </th>
                  </tr>
                  {deArea.map((f, i) => (
                    <Fila key={f.id} f={f} n={i + 1} editable={editable} conClave={conClave} gestiona={gestiona} ocupado={ocupado} idCelda={idCelda} abajo={deArea[i + 1]?.id}
                      quitar={() => setPorQuitar(f)} />
                  ))}
                  {!deArea.length && (
                    <tr><td colSpan={COLUMNAS.length + 2 + (editable ? 1 : 0)} className={cx(borde, "h-10 px-3 normal-case text-tinta-3")}>Sin colaboradores en esta área.</td></tr>
                  )}
                  <tr className="font-bold">
                    <th colSpan={2} scope="row" className={cx(borde, "fija-fin sticky left-0 z-10 h-8 bg-[#f3f3f3] px-2 text-left")}>TOTAL {NOMBRE_AREA[a]}</th>
                    {COLUMNAS.map((c) => (
                      <td key={c.titulo} className={cx(borde, "cifra bg-[#f3f3f3] px-1.5 text-right")}>
                        {c.titulo === "PAGO" ? cifra(suma.pago) : c.titulo === "TOTAL DESC." ? cifra(suma.descuentos) : c.titulo === "SUELDO A PAGAR" ? cifra(suma.neto)
                          : c.tipo === "numero" && ["sueldo_mensual", "adelanto", "desc_planilla", "faltas", "vacaciones", "cumpleanos", "otros", "inventario", "buena_salud", "otros_desc"].includes(c.campo)
                            ? cifra(deArea.reduce((s, f) => s + (f[c.campo] ?? 0), 0)) : ""}
                      </td>
                    ))}
                    {editable && <td className={cx(borde, "bg-[#f3f3f3]")} />}
                  </tr>
                </tbody>
              );
            })}
            {area === "TODAS" && filas.length > 0 && (
              <tfoot className="sticky bottom-0 z-20 font-bold">
                <tr>
                  <th colSpan={2} scope="row" className={cx(borde, "fija-fin sticky left-0 z-10 h-9 bg-[#0d3b42] px-2 text-white text-left")}>TOTAL PLANILLA</th>
                  {COLUMNAS.map((c) => (
                    <td key={c.titulo} className={cx(borde, "cifra bg-[#0d3b42] px-1.5 text-white text-right")}>
                      {c.titulo === "PAGO" ? cifra(total.pago) : c.titulo === "TOTAL DESC." ? cifra(total.descuentos) : c.titulo === "SUELDO A PAGAR" ? cifra(total.neto)
                        : c.tipo === "numero" && c.campo === "sueldo_mensual" ? cifra(filas.reduce((s, f) => s + f.sueldo_mensual, 0)) : ""}
                    </td>
                  ))}
                  {editable && <td className={cx(borde, "bg-[#0d3b42]")} />}
                </tr>
              </tfoot>
            )}
          </table>
          {!filas.length && (
            <p className="px-4 py-10 text-center text-sm normal-case text-tinta-3">
              Sin planilla registrada en este mes.
            </p>
          )}
        </div>
        <PestanasMeses periodo={periodo} anios={anios} ruta="/planillas" empresa={empresa} />
      </div>
      ) : (
      <>
        {/* Gerencia: el resumen arriba; los meses a la vista y el detalle por colaborador a un clic */}
        <div className="overflow-hidden rounded-lg border border-borde-fuerte bg-white shadow-tarjeta">
          <PestanasMeses periodo={periodo} anios={anios} ruta="/planillas" empresa={empresa} />
        </div>
        <SeccionPlegable titulo={`Planilla por colaborador de ${nombreEmpresa}`} descripcion={`${MESES[mes - 1]} ${anio}${area !== "TODAS" ? `, ${NOMBRE_AREA[area].toLowerCase()}` : ""}, a pagar S/ ${monto(total.neto)}`}>
        <div ref={marcarCorrido} className="desplazable max-h-[70vh] overflow-auto">
          <table aria-label="Planilla del mes" className="border-separate border-spacing-0 text-[12px] uppercase text-[#1b1b1b]" style={{ tableLayout: "fixed", width: COLUMNAS.reduce((s, c) => s + c.ancho, 0) + 40 + 132 + (editable ? 36 : 0) }}>
            <colgroup>
              <col style={{ width: 40 }} />
              <col style={{ width: 132 }} />
              {COLUMNAS.map((c) => <col key={c.titulo} style={{ width: c.ancho }} />)}
              {editable && <col style={{ width: 36 }} />}
            </colgroup>
            <thead className="sticky top-0 z-20">
              <tr>
                <th colSpan={2} className={cx(borde, "fija-oscura fija-fin sticky left-0 z-30 h-7 bg-[#0d3b42] text-white")} />
                {GRUPOS.map((g) => <th key={g.titulo} colSpan={g.columnas.length} className={cx(borde, g.color, "text-center text-[11px] font-bold tracking-wide")}>{g.titulo}</th>)}
                {editable && <th className={cx(borde, "bg-[#0d3b42]")} />}
              </tr>
              <tr>
                <th scope="col" className={cx(borde, "fija-clara sticky left-0 z-30 h-11 bg-[#d6e7ea] px-1 text-center font-bold")}>N°</th>
                <th scope="col" className={cx(borde, "fija-clara fija-fin sticky left-10 z-30 bg-[#d6e7ea] px-1.5 text-left font-bold")}>PLANILLA</th>
                {COLUMNAS.map((c) => (
                  <th key={c.titulo} scope="col" className={cx(borde, "px-1.5 text-[10.5px] font-bold leading-tight", c.tipo === "calculo" ? "bg-[#eaf3f4]" : "bg-[#d6e7ea]", (c.tipo === "numero" || c.tipo === "calculo") && "text-right")}>{c.titulo}</th>
                ))}
                {editable && <th className={cx(borde, "bg-[#d6e7ea]")}><span className="sr-only">Quitar</span></th>}
              </tr>
            </thead>
            {visibles.map((a) => {
              const deArea = filas.filter((f) => f.area === a);
              if (!deArea.length && area === "TODAS") return null;
              const suma = sumar(deArea);
              return (
                <tbody key={a}>
                  <tr>
                    <th colSpan={COLUMNAS.length + 2 + (editable ? 1 : 0)} scope="colgroup" className={cx(borde, "h-8 bg-[#fff2cc] px-2 text-left text-[12.5px] font-bold")}>
                      <span className="sticky left-2">PLANILLA {NOMBRE_AREA[a]} ({deArea.length} {deArea.length === 1 ? "COLABORADOR" : "COLABORADORES"})</span>
                    </th>
                  </tr>
                  {deArea.map((f, i) => (
                    <Fila key={f.id} f={f} n={i + 1} editable={editable} conClave={conClave} gestiona={gestiona} ocupado={ocupado} idCelda={idCelda} abajo={deArea[i + 1]?.id}
                      quitar={() => setPorQuitar(f)} />
                  ))}
                  {!deArea.length && (
                    <tr><td colSpan={COLUMNAS.length + 2 + (editable ? 1 : 0)} className={cx(borde, "h-10 px-3 normal-case text-tinta-3")}>Sin colaboradores en esta área.</td></tr>
                  )}
                  <tr className="font-bold">
                    <th colSpan={2} scope="row" className={cx(borde, "fija-fin sticky left-0 z-10 h-8 bg-[#f3f3f3] px-2 text-left")}>TOTAL {NOMBRE_AREA[a]}</th>
                    {COLUMNAS.map((c) => (
                      <td key={c.titulo} className={cx(borde, "cifra bg-[#f3f3f3] px-1.5 text-right")}>
                        {c.titulo === "PAGO" ? cifra(suma.pago) : c.titulo === "TOTAL DESC." ? cifra(suma.descuentos) : c.titulo === "SUELDO A PAGAR" ? cifra(suma.neto)
                          : c.tipo === "numero" && ["sueldo_mensual", "adelanto", "desc_planilla", "faltas", "vacaciones", "cumpleanos", "otros", "inventario", "buena_salud", "otros_desc"].includes(c.campo)
                            ? cifra(deArea.reduce((s, f) => s + (f[c.campo] ?? 0), 0)) : ""}
                      </td>
                    ))}
                    {editable && <td className={cx(borde, "bg-[#f3f3f3]")} />}
                  </tr>
                </tbody>
              );
            })}
            {area === "TODAS" && filas.length > 0 && (
              <tfoot className="sticky bottom-0 z-20 font-bold">
                <tr>
                  <th colSpan={2} scope="row" className={cx(borde, "fija-fin sticky left-0 z-10 h-9 bg-[#0d3b42] px-2 text-white text-left")}>TOTAL PLANILLA</th>
                  {COLUMNAS.map((c) => (
                    <td key={c.titulo} className={cx(borde, "cifra bg-[#0d3b42] px-1.5 text-white text-right")}>
                      {c.titulo === "PAGO" ? cifra(total.pago) : c.titulo === "TOTAL DESC." ? cifra(total.descuentos) : c.titulo === "SUELDO A PAGAR" ? cifra(total.neto)
                        : c.tipo === "numero" && c.campo === "sueldo_mensual" ? cifra(filas.reduce((s, f) => s + f.sueldo_mensual, 0)) : ""}
                    </td>
                  ))}
                  {editable && <td className={cx(borde, "bg-[#0d3b42]")} />}
                </tr>
              </tfoot>
            )}
          </table>
          {!filas.length && (
            <p className="px-4 py-10 text-center text-sm normal-case text-tinta-3">
              Sin planilla registrada en este mes.
            </p>
          )}
        </div>
        </SeccionPlegable>
      </>
      )}
      {registra && filas.length > 0 && <BarraGuardar temas={AYUDA} />}
      {porQuitar && (
        <DialogoConfirmar titulo={porQuitar.colaborador ? `Quitar a ${porQuitar.colaborador}` : "Quitar esta fila"} detalle={`Se borran sus datos de la planilla de ${MESES[mes - 1].toLowerCase()} ${anio} y no se pueden recuperar. Los otros meses no cambian.`}
          accion="Quitar" alCerrar={() => setPorQuitar(null)}
          alAceptar={() => { const { id } = porQuitar; setPorQuitar(null); accion(() => quitarColaborador(id), "Fila quitada."); }} />
      )}
    </div>
  );
}

function Fila({ f, n, editable, conClave, gestiona, ocupado, idCelda, abajo, quitar }: {
  f: FilaPlanilla; n: number; editable: boolean; conClave: boolean; gestiona: boolean; ocupado: boolean;
  idCelda: (id: number, campo: string) => string; abajo?: number; quitar: () => void;
}) {
  const guardar = (campo: string) => (valor: string, clave?: string) => cambiarPlanilla({ id: f.id, campo, valor, clave });
  const celda = (c: Columna): ReactNode => {
    if (c.tipo === "calculo") return <span className={cx("cifra block px-1.5 text-right", c.fuerte && "font-bold")}>{cifra(c.valor(f))}</span>;
    if (c.tipo === "pago") {
      return editable
        ? <SelectLista valor={f.tipo_pago} etiqueta={`Qué se paga en la fila ${n}`} opciones={TIPOS_PAGO.map((t) => [t, NOMBRE_TIPO[t]])} conClave={conClave} guardar={guardar("tipo_pago")} />
        : <span className="block px-1.5 text-[11.5px] font-semibold">{NOMBRE_TIPO[f.tipo_pago]}</span>;
    }
    if (c.tipo === "texto") {
      const lista = c.campo === "cargo" ? `cargos-${f.area}` : c.campo === "colaborador" ? `nombres-${f.area}` : undefined;
      return editable
        ? <CeldaTexto id={idCelda(f.id, c.campo)} valor={f[c.campo]} lista={lista} conClave={conClave} etiqueta={`${c.titulo} de la fila ${n}`} guardar={guardar(c.campo)} />
        : <span className="block truncate px-1.5" title={f[c.campo]}>{f[c.campo]}</span>;
    }
    const v = f[c.campo];
    return editable
      ? <CeldaNumero id={idCelda(f.id, c.campo)} abajo={abajo ? idCelda(abajo, c.campo) : undefined} valor={v} decimales={c.decimales} conClave={conClave}
          etiqueta={`${c.titulo} de ${f.colaborador || `la fila ${n}`}`} guardar={guardar(c.campo)} />
      : <span className="cifra block px-1.5 text-right">{v === null || v === 0 ? "" : c.decimales === 4 ? v.toFixed(2) : monto(v)}</span>;
  };
  return (
    <tr className="group hover:bg-[#f4f9f6]">
      <td className={cx(borde, "sticky left-0 z-10 h-[30px] bg-white px-1 text-center text-tinta-3 group-hover:bg-[#f4f9f6]")}>{n}</td>
      <td className={cx(borde, "fija-fin sticky left-10 z-10 bg-white p-0 group-hover:bg-[#f4f9f6]")}>
        {editable
          ? <SelectLista valor={f.area} etiqueta={`Planilla de la fila ${n}`} opciones={AREAS.map((a) => [a, NOMBRE_AREA[a]])} conClave={conClave} guardar={guardar("area")} />
          : <span className="block px-1.5 text-[11.5px] font-semibold">{NOMBRE_AREA[f.area]}</span>}
      </td>
      {COLUMNAS.map((c) => (
        <td key={c.titulo} className={cx(borde, "h-[30px] p-0", c.tipo === "calculo" && "bg-[#f3f8f9]", c.tipo === "calculo" && c.fuerte && "bg-[#eaf3f4]")}>{celda(c)}</td>
      ))}
      {editable && (
        <td className={cx(borde, "p-0 text-center")}>
          {gestiona && (
            <button type="button" disabled={ocupado} onClick={quitar} aria-label={`Quitar a ${f.colaborador || `la fila ${n}`}`}
              className="grid size-full place-items-center text-tinta-3 opacity-40 transition hover:text-peligro hover:opacity-100 group-hover:opacity-100">
              <Trash2 className="size-3.5" aria-hidden />
            </button>
          )}
        </td>
      )}
    </tr>
  );
}

const AYUDA: [string, string][] = [
  ["Registrar o cambiar", "Clic en la celda, escriba y presione Enter o Guardar. También se guarda al pasar a otra celda."],
  ["Se equivocó", "Esc antes de guardar. Después de guardar, presione Deshacer en la barra de abajo."],
  ["Agregar personal", "Botón Agregar colaborador. Con el mes vacío, Copiar personal del mes anterior."],
  ["Quitar a alguien", "El tacho al final de su fila. Se quita solo de este mes."],
  ["Ver una sola planilla", "Clic en su cuadro de arriba. Total muestra todas."],
  ["Mes cerrado", "Doble clic en la celda y la contraseña que entrega gerencia."],
];

type Guardar = (valor: string, clave?: string) => Promise<ResultadoAccion>;

/** Planilla o qué se paga: lista para elegir. En un mes cerrado, doble clic y la clave para cambiarlo. */
function SelectLista({ valor, etiqueta, opciones, conClave, guardar }: { valor: string; etiqueta: string; opciones: [string, string][]; conClave: boolean; guardar: Guardar }) {
  const ref = useRef<HTMLSelectElement>(null);
  const c = useClaveCelda(conClave, ref);
  return (
    <>
      <select ref={ref} aria-label={etiqueta} value={valor} tabIndex={c.bloqueada ? -1 : undefined}
        onMouseDown={(e) => { if (c.bloqueada) e.preventDefault(); }}
        onKeyDown={(e) => { if (c.bloqueada && e.key !== "Tab") e.preventDefault(); }}
        onDoubleClick={c.pedir}
        onBlur={() => c.soltar()}
        onChange={(e) => {
          const clave = c.clave;
          conBarra(guardar(e.target.value, clave), () => guardar(valor, clave)).then((r) => { if (!r.ok) avisar(r.error, "error"); c.soltar(); });
        }}
        className={cx("h-full w-full bg-transparent px-1 text-[11.5px] font-semibold uppercase outline-none", c.bloqueada ? "cursor-default" : "focus:shadow-[inset_0_0_0_2px_#1a7f43]")}>
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {c.dialogo}
    </>
  );
}

/** Celda de texto: se guarda en mayúsculas al salir de ella. En un mes cerrado, doble clic y la clave. */
function CeldaTexto({ id, valor, lista, conClave, etiqueta, guardar }: { id: string; valor: string; lista?: string; conClave: boolean; etiqueta: string; guardar: Guardar }) {
  const ref = useRef<HTMLInputElement>(null);
  const cancelada = useRef(false);
  const [texto, setTexto] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const c = useClaveCelda(conClave, ref);
  return (
    <>
      <input ref={ref} id={id} aria-label={etiqueta} autoComplete="off" list={c.bloqueada ? undefined : lista} value={texto ?? valor} title={valor} readOnly={c.bloqueada}
        tabIndex={c.bloqueada ? -1 : undefined}
        onMouseDown={(e) => { if (c.bloqueada) e.preventDefault(); }}
        onDoubleClick={c.pedir}
        onChange={(e) => { const t = e.target.value.toUpperCase(); setTexto(t); marcarEscritura(t.trim() !== valor); }}
        onBlur={() => {
          marcarEscritura(false);
          const descartar = cancelada.current;
          cancelada.current = false;
          if (descartar || texto === null || texto.trim() === valor) { setTexto(null); return c.soltar(); }
          const clave = c.clave;
          iniciar(async () => { const r = await conBarra(guardar(texto, clave), () => guardar(valor, clave)); if (!r.ok) avisar(r.error, "error"); setTexto(null); c.soltar(); });
        }}
        onKeyDown={(e) => {
          if (c.bloqueada) return;
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") { cancelada.current = true; (e.target as HTMLInputElement).blur(); }
        }}
        className={cx("h-full w-full truncate bg-transparent px-1.5 uppercase outline-none", c.bloqueada ? "cursor-default select-none caret-transparent" : "focus:bg-white focus:shadow-[inset_0_0_0_2px_#1a7f43]", guardando && "text-tinta-3")} />
      {c.dialogo}
    </>
  );
}
