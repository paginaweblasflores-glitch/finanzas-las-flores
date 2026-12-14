/**
 * Cálculos del Estado de Resultados (misma lógica del Excel de gerencia):
 *   Utilidad bruta     = Ingresos + costo de ventas (comisiones, planilla producción, proveedores)
 *   Utilidad operativa = Utilidad bruta + gastos operativos
 *   Antes de impuesto  = Utilidad operativa + gastos no operativos
 *   Utilidad neta      = Antes de impuesto + impuesto  (impuesto siempre resta: ya no se "suma" por signo)
 * Convención de signos: ingresos positivos, gastos negativos.
 */
import type { FilaPyg, LineaPyg } from "@/lib/tipos";

export type Matriz = Record<string, number[]>; // linea -> 12 meses

export interface Resultado {
  lineas: Matriz;
  ingresos: number[];
  utilidadBruta: number[];
  utilidadOperativa: number[];
  antesImpuesto: number[];
  utilidadNeta: number[];
  costoLaboral: number[];
  proveedores: number[];
  marketing: number[];
  costosVariables: number[];
  mesesConDatos: number[];
}

const ceros = () => Array<number>(12).fill(0);
const sumar = (a: number[], b: number[]) => a.map((v, i) => v + b[i]);
export const total = (a: number[]) => a.reduce((s, v) => s + v, 0);

export function calcularResultado(filas: FilaPyg[], lineas: LineaPyg[], anio: number): Resultado {
  const m: Matriz = Object.fromEntries(lineas.map((l) => [l.codigo, ceros()]));
  for (const f of filas) {
    if (f.anio !== anio || !m[f.linea]) continue;
    m[f.linea][f.mes - 1] += f.importe;
  }
  const grupo = (g: LineaPyg["grupo"]) =>
    lineas.filter((l) => l.grupo === g).reduce((acc, l) => sumar(acc, m[l.codigo]), ceros());

  // Las comisiones de pago (Culqi) se restan de las ventas, como en el Excel
  const ingresos = grupo("ingresos");
  const utilidadBruta = sumar(ingresos, grupo("costo_ventas"));
  const utilidadOperativa = sumar(utilidadBruta, grupo("gasto_operativo"));
  const antesImpuesto = sumar(utilidadOperativa, grupo("no_operativo"));
  // Impuesto siempre como gasto (corrige el signo, "utilidad neta corregida")
  const impuesto = m.impuesto ? m.impuesto.map((v) => -Math.abs(v)) : ceros();
  const utilidadNeta = sumar(antesImpuesto, impuesto);

  const costoLaboral = lineas.filter((l) => l.es_laboral).reduce((acc, l) => sumar(acc, m[l.codigo].map((v) => -v)), ceros());
  const proveedores = (m.proveedores ?? ceros()).map((v) => -v);
  const marketing = (m.marketing ?? ceros()).map((v) => -v);
  const costosVariables = sumar(proveedores, (m.planilla_produccion ?? ceros()).map((v) => -v));

  const mesesConDatos = ingresos
    .map((v, i) => (v !== 0 || lineas.some((l) => m[l.codigo][i] !== 0) ? i + 1 : 0))
    .filter(Boolean);

  return {
    lineas: m, ingresos, utilidadBruta, utilidadOperativa, antesImpuesto, utilidadNeta,
    costoLaboral, proveedores, marketing, costosVariables, mesesConDatos,
  };
}

/** Deja solo los meses del corte (semestre, trimestre o mes); el resto queda en cero. */
export function recortar(r: Resultado, meses: number[]): Resultado {
  const dentro = new Set(meses);
  const f = (a: number[]) => a.map((v, i) => (dentro.has(i + 1) ? v : 0));
  return {
    lineas: Object.fromEntries(Object.entries(r.lineas).map(([k, v]) => [k, f(v)])),
    ingresos: f(r.ingresos),
    utilidadBruta: f(r.utilidadBruta),
    utilidadOperativa: f(r.utilidadOperativa),
    antesImpuesto: f(r.antesImpuesto),
    utilidadNeta: f(r.utilidadNeta),
    costoLaboral: f(r.costoLaboral),
    proveedores: f(r.proveedores),
    marketing: f(r.marketing),
    costosVariables: f(r.costosVariables),
    mesesConDatos: r.mesesConDatos.filter((m) => dentro.has(m)),
  };
}

/**
 * Un mes tiene resultado cuando están sus dos partes: las ventas (flujo mayor) y las compras (flujo menor).
 * Con una sola, la utilidad saldría falsa; esos montos se ven en el estado de resultados, pero no suman.
 */
export const mesesCompletos = (r: Resultado) => r.mesesConDatos.filter((m) => r.ingresos[m - 1] > 0 && r.proveedores[m - 1] > 0);
export const soloCompletos = (r: Resultado) => recortar(r, mesesCompletos(r));
export const mesesParciales = (r: Resultado) => r.mesesConDatos.filter((m) => !mesesCompletos(r).includes(m)).map((mes) => ({ mes, falta: r.ingresos[mes - 1] > 0 ? ("gastos" as const) : ("ventas" as const) }));

/** ¿A dónde se fue el dinero? Gasto del periodo agrupado en rubros fáciles de leer (montos positivos). */
export function gastoPorRubro(r: Resultado, lineas: LineaPyg[]): { nombre: string; valor: number }[] {
  const rubros: [string, string[]][] = [
    ["Proveedores", ["proveedores"]],
    ["Planillas y beneficios", lineas.filter((l) => l.es_laboral).map((l) => l.codigo)],
    ["Gastos operativos", ["marketing", "gastos_administrativos", "gastos_gestion", "inversion", "consumo", "profesionalizacion", "delivery", "movilidad"]],
    ["Comisiones de cobro", ["descuentos_cobro"]],
    ["Financieros y otros", ["gastos_financieros", "otros_gastos", "obras", "pago_prestamos"]],
    ["Impuestos", ["impuesto"]],
  ];
  return rubros.map(([nombre, cods]) => ({ nombre, valor: -cods.reduce((s, c) => s + total(r.lineas[c] ?? []), 0) }));
}

export function ratio(a: number, b: number): number | null {
  return b ? a / b : null;
}

/** Semáforo con la regla del Excel: verde en meta; amarillo a pocos puntos; rojo fuera. */
export function semaforo(
  valor: number | null,
  meta: number,
  sentido: "mayor" | "menor",
  tolerancia = 0.05,
): "bien" | "atencion" | "mal" | "sin_datos" {
  if (valor === null || !Number.isFinite(valor)) return "sin_datos";
  if (sentido === "mayor") return valor >= meta ? "bien" : valor >= meta - tolerancia ? "atencion" : "mal";
  return valor <= meta ? "bien" : valor <= meta + tolerancia ? "atencion" : "mal";
}

export interface Indicador {
  clave: string;
  nombre: string;
  definicion: string;
  valor: number | null;
  meta: number | null;
  sentido: "mayor" | "menor";
  tolerancia: number;
}

export function indicadores(r: Resultado, p: Record<string, number>): Indicador[] {
  const ventas = total(r.ingresos);
  const prov = total(r.proveedores);
  const lab = total(r.costoLaboral);
  return [
    { clave: "margen_bruto", nombre: "Margen bruto", definicion: "Utilidad bruta / ingresos", valor: ratio(total(r.utilidadBruta), ventas), meta: p.meta_margen_bruto ?? 0.4, sentido: "mayor", tolerancia: 0.05 },
    { clave: "margen_operativo", nombre: "Margen operativo", definicion: "Utilidad operativa / ingresos", valor: ratio(total(r.utilidadOperativa), ventas), meta: p.meta_margen_operativo ?? 0.15, sentido: "mayor", tolerancia: 0.05 },
    { clave: "margen_neto", nombre: "Margen neto", definicion: "Utilidad neta / ingresos", valor: ratio(total(r.utilidadNeta), ventas), meta: p.meta_margen_neto ?? 0.1, sentido: "mayor", tolerancia: 0.03 },
    { clave: "proveedores", nombre: "Costo de proveedores", definicion: "Proveedores / ingresos", valor: ratio(prov, ventas), meta: p.meta_proveedores ?? 0.35, sentido: "menor", tolerancia: 0.05 },
    { clave: "costo_laboral", nombre: "Costo laboral total", definicion: "Todas las planillas y beneficios / ingresos", valor: ratio(lab, ventas), meta: p.meta_costo_laboral ?? 0.3, sentido: "menor", tolerancia: 0.05 },
    { clave: "prime_cost", nombre: "Prime cost", definicion: "(Proveedores + costo laboral) / ingresos", valor: ratio(prov + lab, ventas), meta: p.meta_prime_cost ?? 0.65, sentido: "menor", tolerancia: 0.05 },
    { clave: "marketing", nombre: "Marketing", definicion: "Marketing / ingresos", valor: ratio(total(r.marketing), ventas), meta: p.meta_marketing ?? 0.03, sentido: "menor", tolerancia: 0.02 },
  ];
}

/** Punto de equilibrio: costos fijos / % de contribución (variables = proveedores + planilla de producción). */
export function puntoEquilibrio(r: Resultado) {
  const ventas = total(r.ingresos);
  const variables = total(r.costosVariables);
  const contribucion = ventas - variables;
  const pctContribucion = ratio(contribucion, ventas);
  // Fijos = gastos operativos (diferencia entre utilidad bruta y operativa), como en el Excel
  const fijos = total(r.utilidadBruta) - total(r.utilidadOperativa);
  const pe = pctContribucion && pctContribucion > 0 ? fijos / pctContribucion : null;
  const meses = r.mesesConDatos.length || 12;
  return {
    ventas, variables, contribucion, pctContribucion, fijos, pe,
    peMensual: pe !== null ? pe / meses : null,
    holgura: pe ? ventas / pe - 1 : null,
    meses,
  };
}
