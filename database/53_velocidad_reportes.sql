-- =====================================================================
-- 53 · VELOCIDAD CON LOS DATOS CARGADOS (2022-2026)
-- Se puede ejecutar más de una vez. No cambia datos ni permisos: cada usuario ve exactamente lo mismo.
--
-- 1. Estado de resultados: por CADA movimiento se preguntaba aparte si ese mes ya tiene P&G del Excel
--    (fin_mes_con_historico). Con 36 mil movimientos eran segundos. Ahora se cruza una sola vez con
--    la lista de meses del Excel. Mismo resultado.
-- 2. Reglas de seguridad de las tablas nuevas: preguntaban el rol una vez por fila. Escritas como
--    (select …), se pregunta una sola vez por consulta (igual que en database/13).
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Estado de resultados
-- ---------------------------------------------------------------------
create or replace function public.fin_pyg(p_desde int, p_hasta int, p_negocio smallint default null)
returns table (anio int, mes int, linea text, importe numeric)
language sql stable security invoker set search_path = public
as $$
  with meses_excel as (
    select distinct h.negocio_id, h.anio::int as anio, h.mes::int as mes from fin_pyg_historico h
  )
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
      and not exists (
        select 1 from meses_excel x
        where x.negocio_id = m.negocio_id and x.anio = extract(year from m.fecha)::int and x.mes = extract(month from m.fecha)::int
      )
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
  with meses_excel as (
    select distinct h.negocio_id, h.mes::int as mes from fin_pyg_historico h where h.anio = p_anio
  )
  select extract(month from m.fecha)::int, c.flujo, c.nombre, s.nombre,
         sum(case when m.tipo = 'ingreso' then m.importe else -m.importe end)::numeric
  from fin_movimientos m
  join fin_subcategorias s on s.id = m.subcategoria_id
  join fin_categorias c on c.id = s.categoria_id
  where s.linea_pyg = p_linea
    and m.tipo in ('ingreso', 'egreso')
    and not m.anulado and m.estado = 'confirmado'
    and m.fecha >= make_date(p_anio, 1, 1) and m.fecha < make_date(p_anio + 1, 1, 1)
    and (p_negocio is null or m.negocio_id = p_negocio)
    and not exists (select 1 from meses_excel x where x.negocio_id = m.negocio_id and x.mes = extract(month from m.fecha)::int)
  group by 1, 2, 3, 4
$$;

create or replace function public.fin_pyg_detalle_anio(p_anio int, p_negocio smallint default null)
returns table (linea text, mes int, flujo text, categoria text, subcategoria text, importe numeric)
language sql stable security invoker set search_path = public
as $$
  with meses_excel as (
    select distinct h.negocio_id, h.mes::int as mes from fin_pyg_historico h where h.anio = p_anio
  )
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
    and not exists (select 1 from meses_excel x where x.negocio_id = m.negocio_id and x.mes = extract(month from m.fecha)::int)
  group by 1, 2, 3, 4, 5
$$;

-- ---------------------------------------------------------------------
-- 2. Reglas de seguridad: el rol se pregunta una vez por consulta
-- ---------------------------------------------------------------------
-- Administración
alter policy adm_puntos_leer on public.adm_puntos_venta using ((select seg_es_gerente()) or negocio_id = (select seg_mi_negocio()));
alter policy adm_puntos_cambiar on public.adm_puntos_venta using (negocio_id = (select seg_mi_negocio())) with check (negocio_id = (select seg_mi_negocio()));
alter policy adm_puntos_crear on public.adm_puntos_venta with check (negocio_id = (select seg_mi_negocio()));
alter policy adm_metas_leer on public.adm_metas using (
  (select seg_es_gerente()) or punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())));
alter policy adm_metas_escribir on public.adm_metas
  using (punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())))
  with check (punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())));
alter policy adm_ventas_leer on public.adm_ventas using (
  (select seg_es_gerente()) or punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())));
alter policy adm_ventas_escribir on public.adm_ventas
  using (punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())))
  with check (punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = (select seg_mi_negocio())) and actualizado_por = (select auth.uid()));
alter policy adm_planilla_leer on public.adm_planilla using ((select seg_es_gerente()) or negocio_id = (select seg_mi_negocio()));
alter policy adm_planilla_escribir on public.adm_planilla
  using (negocio_id = (select seg_mi_negocio()))
  with check (negocio_id = (select seg_mi_negocio()) and actualizado_por = (select auth.uid()));

-- Cierre de mes
alter policy cie_gerencia on public.cie_cierres using ((select seg_es_gerente())) with check ((select seg_es_gerente()));

-- Pronóstico contable y lo real de SUNAT
alter policy pro_supuestos_leer on public.pro_supuestos using ((select seg_es_gerente()) or negocio_id = (select pro_mi_negocio()));
alter policy pro_supuestos_escribir on public.pro_supuestos using ((select seg_es_gerente())) with check ((select seg_es_gerente()));
alter policy pro_cuotas_leer on public.pro_cuotas using ((select seg_es_gerente()) or negocio_id = (select pro_mi_negocio()));
alter policy pro_cuotas_escribir on public.pro_cuotas using ((select seg_es_gerente())) with check ((select seg_es_gerente()));
alter policy pro_reales_leer on public.pro_reales using ((select seg_es_gerente()) or negocio_id = (select pro_mi_negocio()));
alter policy pro_reales_escribir on public.pro_reales using ((select seg_es_gerente())) with check ((select seg_es_gerente()));

-- Detalle histórico (database/47): lo mismo que seg_puede_ver_empresa(negocio_id), sin llamarla por fila
do $$
declare
  t text;
begin
  foreach t in array array['com_entregas', 'com_facturas', 'rh_planilla_sunat', 'rh_vacaciones', 'adm_ventas_resumen', 'adm_objetivos']
  loop
    execute format('alter policy %I on public.%I using ((select seg_es_gerente()) or negocio_id = (select pro_mi_negocio()) or negocio_id = (select seg_mi_negocio()))', t || '_leer', t);
  end loop;
end;
$$;

-- Índice para leer la caja menor de una cuenta por fechas
create index if not exists fin_mov_menor_cuenta_fecha_idx on public.fin_movimientos (cuenta_id, fecha) where flujo = 'menor';

commit;

-- Estadísticas al día para que la base elija bien los índices
analyze public.fin_movimientos;
analyze public.fin_pyg_historico;
analyze public.com_facturas;
analyze public.com_entregas;
analyze public.rh_planilla_sunat;
analyze public.pro_reales;

-- Verificación: reglas que todavía preguntan por cada fila (0 esperado)
select 'reglas lentas (0 esperado)' as dato, count(*) as valor
from pg_policies
where schemaname = 'public'
  and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT [a-z_.]+\(\)', '', 'g') ~ '(seg_[a-z_]+|pro_mi_negocio|uid)\(';
