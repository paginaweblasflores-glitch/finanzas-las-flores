-- =====================================================================
-- 28 · Nombres de conceptos con espacios en lugar de puntos
-- ---------------------------------------------------------------------
-- En el Excel se escribe «GASTOS.DE.GESTION»; en el sistema, «GASTOS DE GESTION».
-- Cambia: INGRESA FLUJO MAYOR, GASTOS DE GESTION, GASTOS ADMINISTRATIVOS,
-- MAQUINARIAS O EQUIPOS (flujo menor, las dos empresas) y Flujo menor (flujo mayor).
-- No toca abreviaturas como «Carlos R.» o «B. Nación». No cambia montos.
-- Se puede repetir.
-- =====================================================================
begin;

update public.fin_categorias
   set nombre = regexp_replace(regexp_replace(nombre, '([[:alpha:]])\.([[:alpha:]])', '\1 \2', 'g'), '([[:alpha:]])\.([[:alpha:]])', '\1 \2', 'g')
 where nombre ~ '[[:alpha:]]\.[[:alpha:]]';

update public.fin_subcategorias
   set nombre = regexp_replace(regexp_replace(nombre, '([[:alpha:]])\.([[:alpha:]])', '\1 \2', 'g'), '([[:alpha:]])\.([[:alpha:]])', '\1 \2', 'g')
 where nombre ~ '[[:alpha:]]\.[[:alpha:]]';

-- La tabla dinámica del flujo menor llama así a lo que llega del flujo mayor
create or replace function public.fin_cubo(p_desde date, p_hasta date, p_flujo text, p_por_mes boolean default false)
returns jsonb
language sql stable security invoker set search_path = public
as $$
  with efectos as (
    select m.*, m.cuenta_id as cta, case when m.tipo = 'ingreso' then m.importe else -m.importe end as valor, false as llega
    from fin_movimientos m join fin_cuentas c on c.id = m.cuenta_id and c.flujo = p_flujo
    where m.fecha between p_desde and p_hasta and not m.anulado and m.estado <> 'rechazado'
    union all
    select m.*, m.cuenta_destino_id, m.importe, true
    from fin_movimientos m join fin_cuentas c on c.id = m.cuenta_destino_id and c.flujo = p_flujo
    where m.fecha between p_desde and p_hasta and not m.anulado and m.tipo = 'transferencia' and m.estado = 'confirmado'
  ), filas as (
    select case when p_por_mes then date_trunc('month', e.fecha)::date else e.fecha end as dia,
           e.negocio_id as negocio, e.cta,
           case when p_flujo = 'menor' and e.llega then 'INGRESA FLUJO MAYOR' else coalesce(k.nombre, 'Transferencias') end as concepto,
           case when p_flujo = 'menor' and e.llega then 'CAJA' else coalesce(s.nombre, '(sin detalle)') end as detalle1,
           case when p_por_mes then null
                when p_flujo = 'menor' then e.responsable
                else coalesce(e.responsable, e.descripcion) end as detalle2,
           sum(e.valor) as importe, count(*) as cantidad
    from efectos e
    left join fin_subcategorias s on s.id = e.subcategoria_id
    left join fin_categorias k on k.id = s.categoria_id
    group by 1, 2, 3, 4, 5, 6, (e.valor > 0)  -- lo que entra y lo que sale no se mezclan
  )
  select coalesce(jsonb_agg(jsonb_build_array(dia, negocio, cta, concepto, detalle1, detalle2, importe, cantidad) order by dia), '[]') from filas
$$;

commit;

-- Verificación: conceptos que aún tienen puntos (debe salir vacío)
select flujo, nombre from public.fin_categorias where nombre ~ '[[:alpha:]]\.[[:alpha:]]';
