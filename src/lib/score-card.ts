/** Cálculos del Score Card: ventas por mes, comparación entre años, clientes y ticket promedio. */
export interface DatosScoreCard {
  puntos: { id: number; nombre: string }[];
  ventas: { anio: number; mes: number; punto: number; total: number }[];
  metas: { anio: number; mes: number; punto: number; meta: number }[];
  /** Años sin ventas por día (mes 0: el año completo) y clientes de cada año. */
  resumen: { anio: number; mes: number; ventas: number | null; clientes: number | null }[];
  /** Clientes que administración registra cada mes. */
  clientes: { anio: number; mes: number; clientes: number }[];
  objetivos: string[];
}

const r2 = (x: number) => Math.round(x * 100) / 100;
export const sumar = (xs: number[]) => r2(xs.reduce((s, x) => s + x, 0));
/** Cuánto cambió respecto de antes; null si no hay con qué comparar. */
export const cambio = (ahora: number, antes: number) => (ahora && antes ? ahora / antes - 1 : null);

/** Años con ventas por mes, del más antiguo al más reciente. */
export const aniosConMeses = (d: DatosScoreCard) =>
  [...new Set([...d.ventas.map((v) => v.anio), ...d.resumen.filter((r) => r.mes > 0).map((r) => r.anio)])].sort((a, b) => a - b);

/** El punto con más ventas: los resúmenes de años sin ventas por día son de él. */
function principal(d: DatosScoreCard) {
  const total = new Map<number, number>();
  for (const v of d.ventas) total.set(v.punto, (total.get(v.punto) ?? 0) + v.total);
  return [...total].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Las 12 ventas de un año: de todos los puntos (null) o de los elegidos. */
export function ventasDelAnio(d: DatosScoreCard, anio: number, puntos: number[] | null): number[] {
  const meses = Array<number>(12).fill(0);
  const delAnio = d.ventas.filter((v) => v.anio === anio);
  if (delAnio.length) {
    for (const v of delAnio) if (!puntos || puntos.includes(v.punto)) meses[v.mes - 1] += v.total;
  } else if (!puntos || puntos.includes(principal(d) ?? -1)) {
    for (const r of d.resumen) if (r.anio === anio && r.mes > 0) meses[r.mes - 1] += r.ventas ?? 0;
  }
  return meses.map(r2);
}

/**
 * Los puntos con los que se compara un año: los que ya vendían el año anterior.
 * Un local nuevo no es crecimiento del que ya existía. Null: todos.
 */
export function puntosComparables(d: DatosScoreCard, anio: number): number[] | null {
  const de = (a: number) => new Set(d.ventas.filter((v) => v.anio === a).map((v) => v.punto));
  const [ahora, antes] = [de(anio), de(anio - 1)];
  const comunes = [...ahora].filter((p) => antes.has(p));
  return comunes.length && comunes.length < ahora.size ? comunes : null;
}

/** Meses terminados de un año (0 a 12): el mes en curso no se compara. */
export function mesesTerminados(anio: number, hoy: string) {
  const anioHoy = Number(hoy.slice(0, 4));
  return anio < anioHoy ? 12 : anio > anioHoy ? 0 : Number(hoy.slice(5, 7)) - 1;
}

export interface FilaAnio {
  anio: number;
  ventas: number;
  crecimiento: number | null;
  clientes: number | null;
  variacion: number | null;
  ticket: number | null;
  /** Meses comparados cuando el año está en curso. */
  hasta: number | null;
}

/** Ventas, clientes y ticket promedio de cada año. */
export function porAnio(d: DatosScoreCard, hoy: string): FilaAnio[] {
  const anios = [...new Set([...aniosConMeses(d), ...d.resumen.map((r) => r.anio)])].sort((a, b) => a - b);
  const puntos = puntosComparables(d, anios.at(-1) ?? 0);
  const conMeses = new Set(aniosConMeses(d));
  const filas: FilaAnio[] = [];
  for (const anio of anios) {
    const meses = ventasDelAnio(d, anio, puntos);
    const anual = d.resumen.find((r) => r.anio === anio && r.mes === 0);
    const ventas = conMeses.has(anio) ? sumar(meses) : anual?.ventas ?? 0;
    const delMes = d.clientes.filter((c) => c.anio === anio);
    const clientes = anual?.clientes ?? (delMes.length ? delMes.reduce((s, c) => s + c.clientes, 0) : null);
    // Con clientes solo de algunos meses, el ticket usa las ventas de esos meses
    const ventasTicket = anual?.clientes ? ventas : sumar(delMes.map((c) => meses[c.mes - 1]));
    const previa = filas.at(-1);
    const antes = previa?.anio === anio - 1 ? previa : null;
    const fin = mesesTerminados(anio, hoy);
    const parcial = fin < 12;
    const completo = !!anual?.clientes || delMes.length === 12;
    filas.push({
      anio, ventas, clientes,
      crecimiento: !antes ? null
        : parcial ? cambio(sumar(meses.slice(0, fin)), sumar(ventasDelAnio(d, anio - 1, puntos).slice(0, fin)))
          : cambio(ventas, antes.ventas),
      variacion: antes?.clientes && clientes && !parcial && completo ? cambio(clientes, antes.clientes) : null,
      ticket: clientes && ventasTicket ? ventasTicket / clientes : null,
      hasta: parcial && fin > 0 ? fin : null,
    });
  }
  return filas;
}
