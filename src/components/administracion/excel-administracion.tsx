"use client";

import { FileSpreadsheet } from "lucide-react";
import type { MesVentas } from "@/lib/administracion";
import { AREAS, calcular, NOMBRE_AREA, NOMBRE_TIPO, type FilaPlanilla } from "@/lib/planilla";
import { MESES } from "@/lib/utils";
import { descargar, libroExcel, type CeldaExcel, type ColumnaExcel } from "@/lib/xlsx";
import { GRUPOS } from "./hoja-planilla";

const nombreArchivo = (que: string, empresa: string, periodo: string) => `${que}-${empresa.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${periodo}.xlsx`;
const mesTexto = (periodo: string) => `${MESES[Number(periodo.slice(5, 7)) - 1]} ${periodo.slice(0, 4)}`.toUpperCase();
const vacio = (v: number): CeldaExcel => (Math.abs(v) < 0.005 ? "" : v);

/** «VENTAS POR DIA» del mes: un día por fila, un punto de venta por columna, el total y las metas al pie. */
function excelVentas(datos: MesVentas, periodo: string, hoy: string, empresa: string) {
  const { puntos, ventas, metas } = datos;
  const [anio, mes] = [Number(periodo.slice(0, 4)), Number(periodo.slice(5, 7))];
  const diasMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const dias = Array.from({ length: diasMes }, (_, i) => `${periodo}-${String(i + 1).padStart(2, "0")}`).filter((f) => f <= hoy);
  const deDia = (f: string) => puntos.reduce((s, p) => s + (ventas[f]?.[p.id] ?? 0), 0);
  const total = (id: number) => dias.reduce((s, f) => s + (ventas[f]?.[id] ?? 0), 0);
  const totalMes = dias.reduce((s, f) => s + deDia(f), 0);
  const metaTotal = puntos.reduce((s, p) => s + (metas[p.id] ?? 0), 0);
  const pct = (v: number, m: number): CeldaExcel => (m ? `${((v / m) * 100).toFixed(1)}%` : "");

  const titulos = Array<string>(puntos.length + 2).fill("");
  titulos[0] = `VENTAS POR DIA · ${empresa} · ${mesTexto(periodo)}`;
  descargar(libroExcel({
    hoja: mesTexto(periodo),
    titulos,
    columnas: [
      { titulo: MESES[mes - 1].toUpperCase(), ancho: 13, fondo: "00B050", letraBlanca: false },
      ...puntos.map((p): ColumnaExcel => ({ titulo: p.nombre, ancho: Math.max(14, p.nombre.length + 2), fondo: "00B050", letraBlanca: false })),
      { titulo: "TOTAL DEL DÍA", ancho: 16, fondo: "1F3864", letraBlanca: true },
    ],
    filas: [
      ...dias.map((f) => ({ celdas: [{ fecha: f }, ...puntos.map((p) => vacio(ventas[f]?.[p.id] ?? 0)), vacio(deDia(f))] as CeldaExcel[] })),
      { celdas: ["TOTAL", ...puntos.map((p) => vacio(total(p.id))), vacio(totalMes)], negrita: true },
      { celdas: ["META MENSUAL", ...puntos.map((p) => vacio(metas[p.id] ?? 0)), vacio(metaTotal)], negrita: true },
      { celdas: ["CUMPLIMIENTO", ...puntos.map((p) => pct(total(p.id), metas[p.id] ?? 0)), pct(totalMes, metaTotal)], negrita: true },
    ],
    fijas: 1,
  }), nombreArchivo("ventas", empresa, periodo));
}

const colorDe = (clase: string) => ({ fondo: clase.match(/#([0-9a-f]{6})/i)?.[1] ?? "F0F0F0", letraBlanca: clase.includes("text-white") });

/** La planilla del mes con las mismas columnas de la hoja, por área, y el total al pie. */
function excelPlanilla(filas: FilaPlanilla[], periodo: string, empresa: string) {
  const columnas = GRUPOS.flatMap((g) => g.columnas.map((c) => ({ c, ...colorDe(g.color) })));
  const orden = AREAS.flatMap((a) => filas.filter((f) => f.area === a));
  const valor = (c: (typeof columnas)[number]["c"], f: FilaPlanilla): CeldaExcel =>
    c.tipo === "texto" ? f[c.campo].toUpperCase() : c.tipo === "calculo" ? vacio(c.valor(f)) : f[c.campo] === null ? "" : vacio(f[c.campo] as number);
  const suma = (c: (typeof columnas)[number]["c"]): CeldaExcel =>
    c.tipo === "calculo" && c.fuerte ? vacio(orden.reduce((s, f) => s + c.valor(f), 0))
      : c.tipo === "calculo" && c.titulo === "TOTAL DESC." ? vacio(orden.reduce((s, f) => s + calcular(f).descuentos, 0)) : "";

  const titulos = Array<string>(columnas.length + 3).fill("");
  titulos[0] = `PLANILLA · ${empresa} · ${mesTexto(periodo)}`;
  descargar(libroExcel({
    hoja: mesTexto(periodo),
    titulos,
    columnas: [
      { titulo: "N.º", ancho: 6, fondo: "F0F0F0", letraBlanca: false },
      { titulo: "ÁREA", ancho: 16, fondo: "1F3864", letraBlanca: true },
      { titulo: "TIPO DE PAGO", ancho: 16, fondo: "1F3864", letraBlanca: true },
      ...columnas.map(({ c, fondo, letraBlanca }) => ({ titulo: c.titulo, ancho: Math.max(9, Math.round(c.ancho / 7)), fondo, letraBlanca })),
    ],
    filas: [
      ...orden.map((f, i) => ({ celdas: [{ entero: i + 1 }, NOMBRE_AREA[f.area], NOMBRE_TIPO[f.tipo_pago], ...columnas.map(({ c }) => valor(c, f))] as CeldaExcel[] })),
      { celdas: ["", "TOTAL", "", ...columnas.map(({ c }) => (c.tipo === "texto" && c.campo === "colaborador" ? `${orden.length} PERSONAS` : suma(c)))], negrita: true },
    ],
    fijas: 5,
  }), nombreArchivo("planilla", empresa, periodo));
}

const claseBotonExcel = "flex h-9 items-center gap-1.5 rounded-lg border border-borde-fuerte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fondo disabled:cursor-not-allowed disabled:opacity-45";

export function DescargarVentas({ datos, periodo, hoy, empresa }: { datos: MesVentas; periodo: string; hoy: string; empresa: string }) {
  return (
    <button type="button" disabled={!datos.puntos.length} onClick={() => excelVentas(datos, periodo, hoy, empresa)} className={claseBotonExcel}>
      <FileSpreadsheet className="size-4 text-exito" aria-hidden /> Descargar Excel
    </button>
  );
}

export function DescargarPlanilla({ filas, periodo, empresa }: { filas: FilaPlanilla[]; periodo: string; empresa: string }) {
  return (
    <button type="button" disabled={!filas.length} title={filas.length ? undefined : "No hay colaboradores en este mes"} onClick={() => excelPlanilla(filas, periodo, empresa)} className={claseBotonExcel}>
      <FileSpreadsheet className="size-4 text-exito" aria-hidden /> Descargar Excel
    </button>
  );
}
