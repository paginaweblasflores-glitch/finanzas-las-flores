/**
 * La base entrega como máximo 1000 filas por respuesta. Antes se pedían las páginas una tras otra
 * (un año del flujo menor eran 12 viajes en fila). Ahora la primera página trae también el total
 * de filas y las demás se piden todas a la vez: dos viajes, sea cual sea el tamaño.
 */
export const POR_PAGINA = 1000;

type Respuesta = { data: unknown[] | null; error: { message: string; code?: string } | null; count?: number | null };

/** Pide todas las páginas. `pagina(desde, hasta, contar)`: con contar, la consulta usa select(…, { count: "exact" }). */
export async function todasLasPaginas<T>(
  pagina: (desde: number, hasta: number, contar: boolean) => PromiseLike<Respuesta>,
): Promise<{ filas: T[]; error: Respuesta["error"] }> {
  const primera = await pagina(0, POR_PAGINA - 1, true);
  if (primera.error) return { filas: [], error: primera.error };
  const filas = (primera.data ?? []) as T[];
  const total = primera.count ?? filas.length;
  if (filas.length < POR_PAGINA || total <= POR_PAGINA) return { filas, error: null };

  const resto = await Promise.all(
    Array.from({ length: Math.ceil(total / POR_PAGINA) - 1 }, (_, i) => pagina((i + 1) * POR_PAGINA, (i + 2) * POR_PAGINA - 1, false)),
  );
  for (const r of resto) {
    if (r.error) return { filas: [], error: r.error };
    filas.push(...((r.data ?? []) as T[]));
  }
  return { filas, error: null };
}

/** Opción de select() para la primera página: trae también el total de filas. */
export const conTotal = (contar: boolean) => (contar ? { count: "exact" as const } : undefined);
