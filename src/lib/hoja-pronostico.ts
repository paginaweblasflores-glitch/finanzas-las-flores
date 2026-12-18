import type { Cuota, FilaPronostico, SeccionPronostico } from "@/lib/pronostico";
import { monto } from "@/lib/utils";

/** Una fila de detalle; la nota va en gris junto al nombre. */
export interface DetalleHoja { nombre: string; valores: number[]; total: number; fuerte?: boolean; sangria?: boolean; unidades?: boolean; nota?: string }
/** Una fila principal de la hoja: se ve siempre y al abrirla muestra su detalle. */
export interface GrupoHoja { clave: string; nombre: string; valores: number[]; total: number; notas?: string[]; detalle: DetalleHoja[] }

const r2 = (x: number) => Math.round(x * 100) / 100;
const NOMBRES: Partial<Record<SeccionPronostico["clave"], string>> = {
  ventas: "Ventas a registrar (con IGV)", planilla: "Planilla y EsSalud", gastos: "Alquiler y servicios",
  impuestos: "IGV y renta", declarado: "Ventas declaradas a SUNAT (con IGV)",
};
const deFila = (f: FilaPronostico): DetalleHoja => ({ nombre: f.nombre, valores: f.valores, total: f.total, fuerte: f.fuerte, sangria: f.detalle, unidades: f.unidades });

/** Las secciones del pronóstico (o de lo real) como filas principales con su detalle. La caja va aparte, al pie. */
export function gruposDeHoja(secciones: SeccionPronostico[]): GrupoHoja[] {
  return secciones.filter((s) => s.clave !== "caja").flatMap((s): GrupoHoja[] => {
    // Gastos del mes: son conceptos independientes, no se suman entre sí
    if (s.clave === "gastos_mes") {
      const grupos: GrupoHoja[] = [];
      for (const f of s.filas) {
        if (f.detalle && grupos.length) grupos[grupos.length - 1].detalle.push(deFila(f));
        else grupos.push({ clave: `gasto ${f.nombre}`, nombre: `Gastos del mes: ${f.nombre.toLowerCase()}`, valores: f.valores, total: f.total, detalle: [] });
      }
      return grupos;
    }
    const fuertes = s.filas.filter((f) => f.fuerte && !f.unidades);
    // «Pago total» ya incluye los tributos
    const suman = s.clave === "pagado" ? fuertes.slice(-1) : fuertes;
    const trabajadores = s.filas.find((f) => f.unidades);
    return [{
      clave: s.clave, nombre: NOMBRES[s.clave] ?? s.titulo,
      valores: Array.from({ length: 12 }, (_, i) => r2(suman.reduce((t, f) => t + f.valores[i], 0))),
      total: r2(suman.reduce((t, f) => t + f.total, 0)),
      notas: trabajadores?.valores.map((n) => (n ? `${n} trabajadores${trabajadores.nombre.match(/ \(\d{4}\)$/)?.[0] ?? ""}` : "")),
      // Si un solo renglón es el total, no se repite dentro del detalle
      detalle: s.filas.filter((f) => !(suman.length === 1 && f === suman[0])).map(deFila),
    }];
  });
}

/** En un mes, los préstamos se listan por vencimiento, con su capital, interés y seguro. */
export function conVencimientos(grupos: GrupoHoja[], cuotas: Cuota[], mes: number): GrupoHoja[] {
  const detalle = cuotas.filter((c) => Number(c.vencimiento.slice(5, 7)) === mes).map((c): DetalleHoja => ({
    nombre: `${c.vencimiento.slice(8, 10)}/${c.vencimiento.slice(5, 7)} ${c.prestamo}`,
    valores: Array.from({ length: 12 }, (_, i) => (i === mes - 1 ? c.cuota : 0)), total: c.cuota, sangria: true,
    nota: `capital ${monto(c.amortizacion)}, interés ${monto(c.interes)}${c.seguro ? `, seguro ${monto(c.seguro)}` : ""}`,
  }));
  return grupos.map((g) => (g.clave === "prestamos" ? { ...g, detalle } : g));
}

/** Lo pronosticado contra lo pagado en el flujo menor. Proveedores junta compras y liquidaciones. */
export function comparadoConFlujo(grupos: GrupoHoja[], pagado: Record<string, number[]>, hastaMes: number) {
  const de = (claves: string[], i: number) => grupos.filter((g) => claves.includes(g.clave)).reduce((t, g) => t + g.valores[i], 0);
  return ([["PROVEEDORES", "Proveedores (compras y liquidaciones)", ["compras", "liquidaciones"]], ["PLANILLA", "Planilla", ["planilla"]], ["SUNAT", "SUNAT", ["impuestos"]]] as const)
    .map(([concepto, nombre, claves]) => ({
      nombre,
      previsto: Array.from({ length: 12 }, (_, i) => r2(de([...claves], i))),
      pagado: Array.from({ length: 12 }, (_, i) => (i < hastaMes ? r2(pagado[concepto]?.[i] ?? 0) : 0)),
    }));
}
export type Comparado = ReturnType<typeof comparadoConFlujo>;
