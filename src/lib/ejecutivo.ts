/**
 * Cálculos del panel de gerencia: comparación contra el año anterior, puente de utilidad,
 * ratios, pronóstico móvil y comentario ejecutivo. Todo sale del estado de resultados; nada se escribe a mano.
 */
import type { Corte } from "@/lib/corte";
import { calcularResultado, gastoPorRubro, mesesCompletos, puntoEquilibrio, ratio, recortar, soloCompletos, total, type Resultado } from "@/lib/pyg";
import type { FilaPyg, LineaPyg } from "@/lib/tipos";
import { MESES } from "@/lib/utils";

/** S/ 1,234,567 (sin decimales: en gerencia el céntimo distrae). */
export function enteros(v: number, conSimbolo = true): string {
  const t = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 0 }).format(Math.abs(Math.round(v)));
  return `${Math.round(v) < 0 ? "−" : ""}${conSimbolo ? "S/\u00a0" : ""}${t}`;
}
export const pct = (v: number | null, d = 1) => (v === null || !Number.isFinite(v) ? "—" : `${v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(d)}%`);
/** Diferencia entre dos porcentajes, en puntos. */
export const puntos = (v: number | null) => (v === null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)} pp`);
export const variacion = (a: number, b: number): number | null => (b ? (a - b) / Math.abs(b) : null);

/**
 * Meses que se comparan. El mes en curso no entra en los acumulados: compararlo incompleto contra un mes
 * entero del año pasado daría una caída que no existe. Si se elige justo ese mes, se muestra como «en curso».
 */
export function mesesDelInforme(corte: Corte, hoy: string): { meses: number[]; enCurso: boolean } {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  if (corte.anio !== anioHoy) return { meses: corte.meses, enCurso: false };
  const cerrados = corte.meses.filter((m) => m < mesHoy);
  return cerrados.length ? { meses: cerrados, enCurso: false } : { meses: corte.meses.filter((m) => m <= mesHoy), enCurso: true };
}

export function nombreMeses(meses: number[], anio: number): string {
  if (!meses.length) return String(anio);
  if (meses.length === 12) return `Año ${anio}`;
  if (meses.length === 1) return `${MESES[meses[0] - 1]} ${anio}`;
  return `${MESES[meses[0] - 1]} a ${MESES[meses[meses.length - 1] - 1].toLowerCase()} ${anio}`;
}

/* ------------------------------------------------------------------ */
/* Puente de utilidad neta: del año anterior al actual                   */
/* ------------------------------------------------------------------ */
export interface PasoPuente {
  nombre: string;
  valor: number;
  esTotal: boolean;
}

export function puente(act: Resultado, ant: Resultado, lineas: LineaPyg[], anio: number): PasoPuente[] {
  const netaA = total(ant.utilidadNeta);
  const netaB = total(act.utilidadNeta);
  const ra = gastoPorRubro(ant, lineas);
  const rb = gastoPorRubro(act, lineas);
  const pasos: PasoPuente[] = [{ nombre: "Ingresos", valor: total(act.ingresos) - total(ant.ingresos), esTotal: false }];
  // Gastar menos que el año anterior suma utilidad
  rb.forEach((r, i) => pasos.push({ nombre: r.nombre, valor: ra[i].valor - r.valor, esTotal: false }));
  const resto = netaB - netaA - pasos.reduce((s, p) => s + p.valor, 0);
  if (Math.abs(resto) >= 1) pasos.push({ nombre: "Otros", valor: resto, esTotal: false });
  return [{ nombre: `Neta ${anio - 1}`, valor: netaA, esTotal: true }, ...pasos.filter((p) => Math.abs(p.valor) >= 1), { nombre: `Neta ${anio}`, valor: netaB, esTotal: true }];
}

/* ------------------------------------------------------------------ */
/* Ratios                                                               */
/* ------------------------------------------------------------------ */
export interface Ratio {
  grupo: "Rentabilidad" | "Crecimiento" | "Estructura de costos" | "Riesgo operativo";
  nombre: string;
  formula: string;
  unidad: "porcentaje" | "veces";
  /** `ant`: los mismos meses del año anterior, para los ratios de crecimiento. */
  valor: (r: Resultado, ant?: Resultado | null) => number | null;
  mejor: "alto" | "bajo";
  meta?: number;
  /** Referencia del sector restaurantes de servicio completo. */
  sector?: string;
}

export function listaRatios(p: Record<string, number>): Ratio[] {
  const v = (r: Resultado) => total(r.ingresos);
  const de = (r: Resultado, linea: string) => -total(r.lineas[linea] ?? []);
  const gastoOper = (r: Resultado) => total(r.utilidadBruta) - total(r.utilidadOperativa);
  return [
    { grupo: "Rentabilidad", nombre: "Margen bruto", formula: "Utilidad bruta / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.utilidadBruta), v(r)), mejor: "alto", meta: p.meta_margen_bruto ?? 0.4 },
    { grupo: "Rentabilidad", nombre: "Margen operativo", formula: "Utilidad operativa / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.utilidadOperativa), v(r)), mejor: "alto", meta: p.meta_margen_operativo ?? 0.15, sector: "8.5% a 17.5%" },
    { grupo: "Rentabilidad", nombre: "Margen neto", formula: "Utilidad neta / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.utilidadNeta), v(r)), mejor: "alto", meta: p.meta_margen_neto ?? 0.1, sector: "3% a 5%" },
    { grupo: "Rentabilidad", nombre: "Conversión de utilidad", formula: "Utilidad neta / utilidad bruta", unidad: "porcentaje", valor: (r) => ratio(total(r.utilidadNeta), total(r.utilidadBruta)), mejor: "alto" },
    { grupo: "Crecimiento", nombre: "Crecimiento de ventas", formula: "Ingresos / ingresos de los mismos meses del año anterior − 1", unidad: "porcentaje", valor: (r, a) => (a ? variacion(v(r), v(a)) : null), mejor: "alto", meta: p.meta_crecimiento_ventas ?? 0.05 },
    { grupo: "Crecimiento", nombre: "Crecimiento de utilidad neta", formula: "Utilidad neta / utilidad neta de los mismos meses del año anterior − 1", unidad: "porcentaje", valor: (r, a) => (a ? variacion(total(r.utilidadNeta), total(a.utilidadNeta)) : null), mejor: "alto", meta: p.meta_crecimiento_utilidad ?? 0 },
    { grupo: "Estructura de costos", nombre: "Costo de proveedores", formula: "Proveedores / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.proveedores), v(r)), mejor: "bajo", meta: p.meta_proveedores ?? 0.35 },
    { grupo: "Estructura de costos", nombre: "Costo laboral", formula: "Planillas y beneficios / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.costoLaboral), v(r)), mejor: "bajo", meta: p.meta_costo_laboral ?? 0.3, sector: "20% a 35%" },
    { grupo: "Estructura de costos", nombre: "Costo primo (prime cost)", formula: "(Proveedores + costo laboral) / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.proveedores) + total(r.costoLaboral), v(r)), mejor: "bajo", meta: p.meta_prime_cost ?? 0.65, sector: "55% a 65%" },
    { grupo: "Estructura de costos", nombre: "Gasto operativo", formula: "Gastos operativos / ingresos", unidad: "porcentaje", valor: (r) => ratio(gastoOper(r), v(r)), mejor: "bajo" },
    { grupo: "Estructura de costos", nombre: "Marketing", formula: "Marketing / ingresos", unidad: "porcentaje", valor: (r) => ratio(total(r.marketing), v(r)), mejor: "bajo", meta: p.meta_marketing ?? 0.03 },
    { grupo: "Estructura de costos", nombre: "Gastos administrativos", formula: "Gastos administrativos / ingresos", unidad: "porcentaje", valor: (r) => ratio(de(r, "gastos_administrativos"), v(r)), mejor: "bajo" },
    { grupo: "Estructura de costos", nombre: "Inversión y obras", formula: "(Inversión + obras) / ingresos", unidad: "porcentaje", valor: (r) => ratio(de(r, "inversion") + de(r, "obras"), v(r)), mejor: "bajo" },
    { grupo: "Riesgo operativo", nombre: "Margen de contribución", formula: "(Ingresos − costos variables) / ingresos", unidad: "porcentaje", valor: (r) => puntoEquilibrio(r).pctContribucion, mejor: "alto" },
    { grupo: "Riesgo operativo", nombre: "Margen de seguridad", formula: "(Ingresos − punto de equilibrio) / ingresos", unidad: "porcentaje", valor: (r) => { const e = puntoEquilibrio(r); return e.pe !== null && e.ventas ? (e.ventas - e.pe) / e.ventas : null; }, mejor: "alto" },
    { grupo: "Riesgo operativo", nombre: "Apalancamiento operativo", formula: "Margen de contribución / utilidad operativa", unidad: "veces", valor: (r) => { const u = total(r.utilidadOperativa); return u > 0 ? puntoEquilibrio(r).contribucion / u : null; }, mejor: "bajo" },
  ];
}

export const textoRatio = (r: Ratio, v: number | null) => (v === null ? "—" : r.unidad === "veces" ? `${v.toFixed(1)}×` : pct(v));

export type Estado = "bien" | "atencion" | "mal" | null;
/** Contra la meta: en meta, a menos de 5 puntos, o fuera. */
export function estadoRatio(r: Ratio, v: number | null): Estado {
  if (v === null || r.meta === undefined) return null;
  const d = r.mejor === "alto" ? v - r.meta : r.meta - v;
  return d >= 0 ? "bien" : d >= -0.05 ? "atencion" : "mal";
}

/* ------------------------------------------------------------------ */
/* Todos los años, uno al lado del otro                                 */
/* ------------------------------------------------------------------ */
export interface AnioHistoria {
  anio: number;
  r: Resultado;
  /** Los mismos meses del año anterior. null si alguno de esos meses no tiene datos: el crecimiento saldría falso. */
  ant: Resultado | null;
  completo: boolean;
}

/** El año con que abre gerencia: el actual si ya tiene un mes completo; si no, el último que lo tenga. */
export function anioInicial(filas: FilaPyg[], lineas: LineaPyg[], anios: number[], hoy: string): number {
  return [...anios].sort((a, b) => b - a).find((a) => mesesCompletos(calcularResultado(filas, lineas, a)).length) ?? Number(hoy.slice(0, 4));
}

/** Del más antiguo al más reciente, solo años con ingresos. El año en curso entra con sus meses terminados. */
export function historia(filas: FilaPyg[], lineas: LineaPyg[], anios: number[], hoy: string): AnioHistoria[] {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  return [...anios].sort((a, b) => a - b).map((anio) => {
    const todo = soloCompletos(calcularResultado(filas, lineas, anio));
    const r = anio === anioHoy ? recortar(todo, todo.mesesConDatos.filter((m) => m < mesHoy)) : todo;
    const previo = recortar(soloCompletos(calcularResultado(filas, lineas, anio - 1)), r.mesesConDatos);
    return { anio, r, ant: previo.mesesConDatos.length === r.mesesConDatos.length && total(previo.ingresos) ? previo : null, completo: r.mesesConDatos.length === 12 };
  }).filter((x) => total(x.r.ingresos) > 0);
}

/* ------------------------------------------------------------------ */
/* Pronóstico: 12 meses móviles en tres escenarios                       */
/* ------------------------------------------------------------------ */
export interface MesSerie {
  anio: number;
  mes: number;
  ingresos: number;
  neta: number;
}

export interface Pronostico {
  /** Últimos 12 meses cerrados. */
  real: MesSerie[];
  previo: (MesSerie | null)[];
  futuro: { anio: number; mes: number; escenarios: { ingresos: number; neta: number }[] }[];
  crecimiento: number;
  margen: number;
  escenarios: { nombre: string; crecimiento: number; margen: number; ingresos: number; neta: number }[];
}

export function pronosticar(filas: FilaPyg[], lineas: LineaPyg[], hoy: string, p: Record<string, number>): Pronostico | null {
  const anioHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const porAnio = new Map<number, Resultado>();
  const de = (a: number) => {
    let r = porAnio.get(a);
    if (!r) porAnio.set(a, (r = soloCompletos(calcularResultado(filas, lineas, a))));
    return r;
  };
  // Índice de mes corrido: año × 12 + (mes − 1)
  const corte = anioHoy * 12 + mesHoy - 1; // primer mes sin cerrar
  const leer = (i: number): MesSerie | null => {
    const a = Math.floor(i / 12);
    const m = (i % 12) + 1;
    const r = de(a);
    return r.mesesConDatos.includes(m) ? { anio: a, mes: m, ingresos: r.ingresos[m - 1], neta: r.utilidadNeta[m - 1] } : null;
  };
  const real: MesSerie[] = [];
  for (let i = corte - 12; i < corte; i++) {
    const x = leer(i);
    if (x) real.push(x);
  }
  if (real.length < 3) return null;
  const previo = real.map((x) => leer((x.anio - 1) * 12 + x.mes - 1));

  // Crecimiento solo con los meses que existen en los dos años
  const pares = real.map((x, i) => [x, previo[i]] as const).filter((y): y is readonly [MesSerie, MesSerie] => y[1] !== null && y[1].ingresos > 0);
  const base = pares.reduce((s, [, b]) => s + b.ingresos, 0);
  const crecimiento = base ? pares.reduce((s, [a]) => s + a.ingresos, 0) / base - 1 : 0;
  const ventas = real.reduce((s, x) => s + x.ingresos, 0);
  const margen = ventas ? real.reduce((s, x) => s + x.neta, 0) / ventas : 0;
  const promedio = ventas / real.length;

  const ajustes = [
    { nombre: "Conservador", c: p.esc_crecimiento_conservador ?? -0.05, m: p.esc_margen_conservador ?? -0.02 },
    { nombre: "Base", c: 0, m: 0 },
    { nombre: "Optimista", c: p.esc_crecimiento_optimista ?? 0.05, m: p.esc_margen_optimista ?? 0.02 },
  ];
  const futuro = Array.from({ length: 12 }, (_, k) => {
    const i = corte + k;
    const anio = Math.floor(i / 12);
    const mes = (i % 12) + 1;
    const mismoMes = leer(i - 12)?.ingresos ?? promedio; // conserva la estacionalidad
    return { anio, mes, escenarios: ajustes.map((a) => { const ingresos = mismoMes * (1 + crecimiento + a.c); return { ingresos, neta: ingresos * (margen + a.m) }; }) };
  });
  return {
    real, previo, futuro, crecimiento, margen,
    escenarios: ajustes.map((a, j) => ({
      nombre: a.nombre, crecimiento: crecimiento + a.c, margen: margen + a.m,
      ingresos: futuro.reduce((s, f) => s + f.escenarios[j].ingresos, 0), neta: futuro.reduce((s, f) => s + f.escenarios[j].neta, 0),
    })),
  };
}

/** Cómo cerraría el año: los meses terminados, tal como fueron, más los que faltan según el pronóstico. */
export interface Cierre {
  anio: number;
  real: { meses: number[]; ingresos: number; neta: number };
  falta: number[];
  escenarios: { nombre: string; ingresos: number; neta: number; porVenir: { ingresos: number; neta: number } }[];
  /** Año anterior completo; null si le faltan meses. */
  previo: { ingresos: number; neta: number } | null;
}

export function estimarCierre(p: Pronostico, filas: FilaPyg[], lineas: LineaPyg[], hoy: string): Cierre | null {
  const anio = Number(hoy.slice(0, 4));
  const porVenir = p.futuro.filter((f) => f.anio === anio);
  const real = p.real.filter((x) => x.anio === anio);
  if (!real.length || !porVenir.length) return null;
  const suma = (l: { ingresos: number; neta: number }[]) => ({ ingresos: l.reduce((s, x) => s + x.ingresos, 0), neta: l.reduce((s, x) => s + x.neta, 0) });
  const hecho = suma(real);
  const antes = soloCompletos(calcularResultado(filas, lineas, anio - 1));
  return {
    anio, real: { meses: real.map((x) => x.mes), ...hecho }, falta: porVenir.map((f) => f.mes),
    escenarios: p.escenarios.map((e, j) => {
      const f = suma(porVenir.map((x) => x.escenarios[j]));
      return { nombre: e.nombre, ingresos: hecho.ingresos + f.ingresos, neta: hecho.neta + f.neta, porVenir: f };
    }),
    previo: antes.mesesConDatos.length === 12 ? { ingresos: total(antes.ingresos), neta: total(antes.utilidadNeta) } : null,
  };
}

/* ------------------------------------------------------------------ */
/* Comentario ejecutivo: reglas sobre las cifras, ordenado por impacto   */
/* ------------------------------------------------------------------ */
export interface Hallazgo {
  tono: "favorable" | "desfavorable" | "neutro";
  titulo: string;
  texto: string;
  accion?: string;
  /** Soles en juego: ordena la lista. */
  impacto: number;
}

export interface UnidadNegocio {
  nombre: string;
  act: Resultado;
  ant: Resultado;
}

export function comentar({ act, ant, lineas, parametros, unidades, disponible, anio }: {
  act: Resultado; ant: Resultado | null; lineas: LineaPyg[]; parametros: Record<string, number>; unidades: UnidadNegocio[]; /** null: viendo una sola empresa (el efectivo es de todas). */ disponible: number | null; anio: number;
}): Hallazgo[] {
  const h: Hallazgo[] = [];
  const ventas = total(act.ingresos);
  const meses = Math.max(1, act.mesesConDatos.length);
  if (!ventas) return h;

  if (ant && total(ant.ingresos)) {
    const ventasA = total(ant.ingresos);
    // Qué rubro movió más el margen, en puntos de las ventas
    const ra = gastoPorRubro(ant, lineas);
    const rb = gastoPorRubro(act, lineas);
    const cambios = rb
      .map((r, i) => ({ nombre: r.nombre, antes: ra[i].valor / ventasA, ahora: r.valor / ventas, d: r.valor / ventas - ra[i].valor / ventasA }))
      .filter((c) => Math.abs(c.d) >= 0.003);
    const peor = cambios.filter((c) => c.d > 0).sort((a, b) => b.d - a.d)[0];
    const mejor = cambios.filter((c) => c.d < 0).sort((a, b) => a.d - b.d)[0];
    if (peor) {
      h.push({
        tono: "desfavorable", impacto: peor.d * ventas, titulo: `${peor.nombre} pesa más sobre las ventas`,
        texto: `Pasó de ${pct(peor.antes)} a ${pct(peor.ahora)} de los ingresos (${puntos(peor.d)}). Con la proporción de ${anio - 1}, la utilidad sería ${enteros(peor.d * ventas)} mayor.`,
        accion: peor.nombre === "Proveedores" ? "Revisar precios de compra, mermas y los cinco proveedores de mayor monto." : peor.nombre === "Planillas y beneficios" ? "Contrastar horas y dotación con las ventas de cada mes." : "Revisar el detalle del rubro en el estado de resultados.",
      });
    }
    if (mejor) {
      h.push({
        tono: "favorable", impacto: -mejor.d * ventas, titulo: `${mejor.nombre} mejora su proporción`,
        texto: `Bajó de ${pct(mejor.antes)} a ${pct(mejor.ahora)} de los ingresos (${puntos(mejor.d)}), equivalente a ${enteros(-mejor.d * ventas)} de utilidad adicional.`,
      });
    }
  }

  const primo = (total(act.proveedores) + total(act.costoLaboral)) / ventas;
  const metaPrimo = parametros.meta_prime_cost ?? 0.65;
  if (primo > metaPrimo) {
    h.push({
      tono: "desfavorable", impacto: (primo - metaPrimo) * ventas, titulo: "El costo primo supera la meta",
      texto: `Proveedores y personal suman ${pct(primo)} de los ingresos; la meta es ${pct(metaPrimo, 0)}. La brecha equivale a ${enteros(((primo - metaPrimo) * ventas) / meses)} por mes.`,
      accion: `Cada punto que baje aporta ${enteros((ventas * 0.01) / meses)} mensuales a la utilidad.`,
    });
  } else {
    h.push({ tono: "favorable", impacto: (metaPrimo - primo) * ventas, titulo: "Costo primo dentro de la meta", texto: `Proveedores y personal suman ${pct(primo)} de los ingresos, por debajo del ${pct(metaPrimo, 0)} fijado.` });
  }

  const perdida = act.mesesConDatos.filter((m) => act.utilidadNeta[m - 1] < 0);
  if (perdida.length) {
    const monto = perdida.reduce((s, m) => s - act.utilidadNeta[m - 1], 0);
    h.push({
      tono: "desfavorable", impacto: monto, titulo: `${perdida.length} de ${meses} ${meses === 1 ? "mes cerró" : "meses cerraron"} con pérdida`,
      texto: `${perdida.map((m, i) => (i ? MESES[m - 1].toLowerCase() : MESES[m - 1])).join(", ")}: ${enteros(monto)} en total.`,
      accion: "Ajustar compras y turnos con anticipación en los meses de menor venta.",
    });
  }

  const e = puntoEquilibrio(act);
  if (e.pe !== null && e.ventas) {
    const seg = (e.ventas - e.pe) / e.ventas;
    h.push({
      tono: seg >= 0.1 ? "favorable" : "desfavorable", impacto: seg >= 0.1 ? 0 : Math.abs(e.ventas - e.pe), titulo: seg >= 0 ? `Las ventas están ${pct(e.ventas / e.pe - 1)} sobre el equilibrio operativo` : "Las ventas no cubren los costos fijos",
      texto: `El punto de equilibrio es ${enteros(e.pe / meses)} por mes y se vende ${enteros(e.ventas / meses)}. No incluye gastos financieros ni impuestos.`,
    });
  }

  const conVentas = unidades.filter((u) => total(u.act.ingresos) > 0);
  if (conVentas.length > 1) {
    const orden = conVentas.map((u) => ({ n: u.nombre, m: total(u.act.utilidadNeta) / total(u.act.ingresos), neta: total(u.act.utilidadNeta) })).sort((a, b) => b.m - a.m);
    const a = orden[0];
    const b = orden[orden.length - 1];
    h.push({
      tono: "neutro", impacto: Math.abs(b.neta), titulo: `${a.n} es la unidad más rentable`,
      texto: `Margen neto de ${pct(a.m)}, frente a ${pct(b.m)} de ${b.n}.`,
    });
  }

  const gastoMes = (ventas - total(act.utilidadNeta)) / meses;
  if (gastoMes > 0 && disponible !== null) {
    const dias = (disponible / gastoMes) * 30;
    h.push({
      tono: dias >= 30 ? "favorable" : "desfavorable", impacto: gastoMes * 0.1, titulo: `El dinero disponible cubre ${Math.max(0, Math.round(dias))} días de operación`,
      texto: `${enteros(disponible)} en bancos, efectivo y cajas, frente a un gasto de ${enteros(gastoMes)} por mes.`,
    });
  }
  return h.sort((x, y) => y.impacto - x.impacto);
}

/** Frase principal del informe. */
export function titular(act: Resultado, ant: Resultado | null, anio: number): string {
  const v = total(act.ingresos);
  const n = total(act.utilidadNeta);
  if (!v) return "Todavía no hay ingresos registrados en este periodo.";
  const base = `${n >= 0 ? "Utilidad" : "Pérdida"} neta de ${enteros(Math.abs(n))}, ${pct(n / v)} de los ingresos`;
  const va = ant ? total(ant.ingresos) : 0;
  if (!ant || !va) return `${base}.`;
  const na = total(ant.utilidadNeta);
  const d = variacion(v, va)!;
  return `${base}, ${n >= na ? "por encima" : "por debajo"} de los ${enteros(na)} de ${anio - 1}. Las ventas ${d >= 0 ? "crecieron" : "cayeron"} ${pct(Math.abs(d))}.`;
}

export { calcularResultado, recortar, total };
