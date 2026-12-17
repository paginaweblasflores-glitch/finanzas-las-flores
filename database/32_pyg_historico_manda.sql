-- =====================================================================
-- 32 · Estado de resultados: en un mes que ya tiene su P&G cargado desde
-- el Excel de gerencia (fin_pyg_historico), manda ese P&G.
-- Los movimientos de ese mismo mes (por ejemplo, el flujo menor histórico)
-- se siguen viendo en las hojas y en la tabla dinámica, pero no se suman
-- otra vez al estado de resultados.
-- Ejecutar antes de cargar los flujos de años anteriores (33 en adelante).
-- =====================================================================
begin;

-- ¿Ese mes de esa empresa ya tiene P&G del Excel?
create or replace function public.fin_mes_con_historico(p_negocio smallint, p_fecha date)
returns boolean
language sql stable security invoker set search_path = public
as $$
  select exists (
    select 1 from fin_pyg_historico h
    where h.negocio_id = p_negocio
      and h.anio = extract(year from p_fecha) and h.mes = extract(month from p_fecha)
  )
$$;

create or replace function public.fin_pyg(p_desde int, p_hasta int, p_negocio smallint default null)
returns table (anio int, mes int, linea text, importe numeric)
language sql stable security invoker set search_path = public
as $$
  select t.anio, t.mes, t.linea, sum(t.importe)::numeric
  from (
    select extract(year from m.fecha)::int as anio,
           extract(month from m.fecha)::int as mes,
           s.linea_pyg as linea,
           case when m.tipo = 'ingreso' then m.importe else -m.importe end as importe
    from fin_movimientos m
    join fin_subcategorias s on s.id = m.subcategoria_id
    join fin_lineas_pyg l on l.codigo = s.linea_pyg
    where m.tipo in ('ingreso', 'egreso')
      and not m.anulado and m.estado = 'confirmado'
      and l.grupo <> 'fuera'
      and m.fecha >= make_date(p_desde, 1, 1) and m.fecha < make_date(p_hasta + 1, 1, 1)
      and (p_negocio is null or m.negocio_id = p_negocio)
      and not fin_mes_con_historico(m.negocio_id, m.fecha)
    union all
    select h.anio, h.mes, h.linea_pyg, h.importe
    from fin_pyg_historico h
    where h.anio between p_desde and p_hasta
      and (p_negocio is null or h.negocio_id = p_negocio)
  ) t
  group by t.anio, t.mes, t.linea
$$;

create or replace function public.fin_pyg_detalle(p_anio int, p_linea text, p_negocio smallint default null)
returns table (mes int, flujo text, categoria text, subcategoria text, importe numeric)
language sql stable security invoker set search_path = public
as $$
  select extract(month from m.fecha)::int, c.flujo, c.nombre, s.nombre,
         sum(case when m.tipo = 'ingreso' then m.importe else -m.importe end)::numeric
  from fin_movimientos m
  join fin_subcategorias s on s.id = m.subcategoria_id
  join fin_categorias c on c.id = s.categoria_id
  where s.linea_pyg = p_linea
    and m.tipo in ('ingreso', 'egreso')
    and not m.anulado and m.estado = 'confirmado'
    and extract(year from m.fecha) = p_anio
    and (p_negocio is null or m.negocio_id = p_negocio)
    and not fin_mes_con_historico(m.negocio_id, m.fecha)
  group by 1, 2, 3, 4
$$;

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
    and not fin_mes_con_historico(m.negocio_id, m.fecha)
  group by 1, 2, 3, 4, 5
$$;

grant execute on function public.fin_mes_con_historico(smallint, date) to authenticated;

commit;

-- Verificación: meses con P&G del Excel, por año
select anio, count(distinct mes) as meses_con_pyg_del_excel
from public.fin_pyg_historico group by anio order by anio;
