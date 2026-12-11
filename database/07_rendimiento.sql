-- =====================================================================
-- 07 · Rendimiento: menos consultas por página
-- ---------------------------------------------------------------------
-- - Estado de resultados: el detalle de TODAS las líneas del año en una
--   sola consulta (antes: una consulta por cada línea, ~24).
-- - Resumen por conceptos (año completo): los 12 meses en una sola
--   consulta (antes: 12).
-- - Índice para las entregas por confirmar (se consultan en cada clic
--   para la campana).
-- Filtran por rango de fechas (aprovecha el índice por fecha).
-- Respetan RLS (security invoker): cada usuario ve solo lo suyo.
--
-- El sistema funciona sin este archivo, pero más lento.
-- Se puede ejecutar varias veces sin problema.
-- =====================================================================

-- Detalle de todas las líneas del P&G de un año
create or replace function public.fin_pyg_detalle_anio(p_anio int, p_negocio smallint default null)
returns table (linea text, mes int, flujo text, categoria text, subcategoria text, importe numeric)
language sql stable security invoker set search_path = public
as $$
  select s.linea_pyg, extract(month from m.fecha)::int, c.flujo, c.nombre, s.nombre,
         sum(case when m.tipo = 'ingreso' then m.importe else -m.importe end)::numeric
  from fin_movimientos m
  join fin_subcategorias s on s.id = m.subcategoria_id
  join fin_categorias c on c.id = s.categoria_id
  join fin_lineas_pyg l on l.codigo = s.linea_pyg
  where m.tipo in ('ingreso', 'egreso')
    and not m.anulado and m.estado = 'confirmado'
    and l.grupo <> 'fuera'
    and m.fecha >= make_date(p_anio, 1, 1) and m.fecha < make_date(p_anio + 1, 1, 1)
    and (p_negocio is null or m.negocio_id = p_negocio)
  group by 1, 2, 3, 4, 5
$$;

-- Totales por concepto y mes de un año
create or replace function public.fin_resumen_mensual(
  p_anio int, p_flujo text default null, p_negocio smallint default null
)
returns table (mes int, tipo text, categoria text, subcategoria text, importe numeric, cantidad bigint)
language sql stable security invoker set search_path = public
as $$
  select extract(month from m.fecha)::int, m.tipo, c.nombre, s.nombre, sum(m.importe)::numeric, count(*)
  from fin_movimientos m
  join fin_subcategorias s on s.id = m.subcategoria_id
  join fin_categorias c on c.id = s.categoria_id
  where m.tipo in ('ingreso', 'egreso')
    and not m.anulado and m.estado = 'confirmado'
    and m.fecha >= make_date(p_anio, 1, 1) and m.fecha < make_date(p_anio + 1, 1, 1)
    and (p_flujo is null or m.flujo = p_flujo)
    and (p_negocio is null or m.negocio_id = p_negocio)
  group by 1, 2, 3, 4
$$;

grant execute on function public.fin_pyg_detalle_anio(int, smallint) to authenticated;
grant execute on function public.fin_resumen_mensual(int, text, smallint) to authenticated;

-- Entregas por confirmar (campana y avisos): índice pequeño, solo pendientes
create index if not exists fin_mov_pendientes_idx
  on public.fin_movimientos (fecha)
  where tipo = 'transferencia' and estado = 'pendiente' and not anulado;

-- Estadísticas al día para que la base elija bien los índices
analyze public.fin_movimientos;

-- Verificación: ambas funciones deben devolver filas con los datos de prueba
select 'detalle P&G 2026' as consulta, count(*) as filas from public.fin_pyg_detalle_anio(2026)
union all
select 'resumen mensual 2026', count(*) from public.fin_resumen_mensual(2026);
