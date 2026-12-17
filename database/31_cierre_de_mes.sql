-- =====================================================================
-- 31 · Cierre de mes por persona
-- Gerencia aprueba el mes en reunión; luego cada quien cierra lo suyo:
--   flujo mayor (Ivi), cada caja menor (su jefe contable) y la
--   administración de cada empresa (ventas y planilla).
-- Hasta que se cierra, el mes se corrige libremente. Cerrado, solo con
-- la clave de corrección (y gerencia recibe el aviso). Gerencia puede
-- reabrirlo. Enero a noviembre de 2026 (y antes) quedan cerrados.
-- =====================================================================
begin;

create table if not exists public.cie_cierres (
  ambito      text not null check (ambito in ('mayor', 'caja', 'administracion')),
  -- mayor: 0 · caja: id de la caja menor · administracion: id de la empresa
  ref_id      int not null,
  anio        smallint not null,
  mes         smallint not null check (mes between 1 and 12),
  cerrado_por uuid references public.org_perfiles (id),
  cerrado_en  timestamptz not null default now(),
  primary key (ambito, ref_id, anio, mes)
);

alter table public.cie_cierres enable row level security;
drop policy if exists cie_leer on public.cie_cierres;
create policy cie_leer on public.cie_cierres for select to authenticated using (true);
drop policy if exists cie_gerencia on public.cie_cierres;
create policy cie_gerencia on public.cie_cierres for all to authenticated
  using (seg_es_gerente()) with check (seg_es_gerente());
grant select, insert, update, delete on public.cie_cierres to authenticated;

-- ¿Está cerrado ese mes de ese ámbito?
create or replace function public.cie_cerrado(p_ambito text, p_ref int, p_fecha date)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from cie_cierres
    where ambito = p_ambito and ref_id = p_ref
      and anio = extract(year from p_fecha) and mes = extract(month from p_fecha)
  )
$$;

-- Lo que cierra el usuario con sesión
create or replace function public.cie_mi_ambito(out ambito text, out ref_id int)
language sql stable security definer set search_path = public
as $$
  select case p.rol when 'flujo_mayor' then 'mayor' when 'flujo_menor' then 'caja' when 'administracion' then 'administracion' end,
         case p.rol
           when 'flujo_mayor' then 0
           when 'flujo_menor' then (select min(c.id) from fin_cuentas c where c.responsable_id = p.id and c.tipo = 'caja_menor' and c.activo)
           when 'administracion' then p.negocio_id
         end::int
  from org_perfiles p
  where p.id = auth.uid() and p.activo
$$;

-- Cierra un mes ya terminado. Devuelve el error, o null si se cerró.
create or replace function public.cie_cerrar_mes(p_anio int, p_mes int)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  a record;
begin
  select * into a from cie_mi_ambito();
  if a.ambito is null or a.ref_id is null then
    return 'Su usuario no tiene un mes que cerrar.';
  end if;
  if p_mes not between 1 and 12 or make_date(p_anio, p_mes, 1) >= date_trunc('month', now() at time zone 'America/Lima')::date then
    return 'Solo se cierra un mes ya terminado.';
  end if;
  insert into cie_cierres (ambito, ref_id, anio, mes, cerrado_por)
  values (a.ambito, a.ref_id, p_anio, p_mes, auth.uid())
  on conflict do nothing;
  return null;
end;
$$;

-- Flujo mayor y flujo menor: el mes está abierto mientras no se cierre
-- (flujo menor: la caja del usuario con sesión)
create or replace function public.fin_periodo_abierto(p_flujo text, p_fecha date)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case p_flujo
    when 'mayor' then not cie_cerrado('mayor', 0, p_fecha)
    else not exists (select 1 from seg_mis_cuentas() c where cie_cerrado('caja', c, p_fecha))
  end
$$;

-- Corregir pide la clave solo si el mes ya se cerró
create or replace function public.fin_mes_finalizado(p_flujo text, p_fecha date)
returns boolean
language sql stable security definer set search_path = public
as $$
  select not fin_periodo_abierto(p_flujo, p_fecha)
$$;

-- Ventas, metas y planilla: «cerrado» = la empresa del usuario ya cerró ese mes
create or replace function public.adm_mes_pasado(p_anio int, p_mes int)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(cie_cerrado('administracion', seg_mi_negocio(), make_date(p_anio, p_mes, 1)), false)
$$;

revoke execute on function public.cie_cerrar_mes(int, int), public.cie_mi_ambito() from public, anon;
grant execute on function public.cie_cerrado(text, int, date), public.cie_mi_ambito(), public.cie_cerrar_mes(int, int) to authenticated;
grant execute on function public.adm_mes_pasado(int, int) to authenticated;

-- Cierres iniciales: todo lo anterior a diciembre de 2026, para cada ámbito,
-- desde el primer mes con datos en el sistema
do $$
declare
  v_desde date;
  v_hasta date := date '2026-11-01';
begin
  select date_trunc('month', least(
           (select min(fecha) from fin_movimientos),
           (select min(fecha) from adm_ventas),
           (select min(make_date(anio, mes, 1)) from adm_planilla),
           v_hasta))::date
  into v_desde;

  insert into cie_cierres (ambito, ref_id, anio, mes)
  select x.ambito, x.ref_id, extract(year from m)::int, extract(month from m)::int
  from (
    select 'mayor' ambito, 0 ref_id
    union all select 'caja', id from fin_cuentas where tipo = 'caja_menor' and activo
    union all select distinct 'administracion', negocio_id::int from org_perfiles where rol = 'administracion' and negocio_id is not null
  ) x
  cross join generate_series(v_desde, v_hasta, interval '1 month') m
  on conflict do nothing;

  -- Lo que gerencia ya había cerrado por flujo pasa a cada ámbito de ese flujo
  insert into cie_cierres (ambito, ref_id, anio, mes, cerrado_por, cerrado_en)
  select 'mayor', 0, anio, mes, cerrado_por, cerrado_en from fin_cierres where flujo = 'mayor'
  union all
  select 'caja', c.id, f.anio, f.mes, f.cerrado_por, f.cerrado_en
  from fin_cierres f cross join fin_cuentas c
  where f.flujo = 'menor' and c.tipo = 'caja_menor' and c.activo
  on conflict do nothing;
end;
$$;

commit;

-- Verificación: noviembre cerrado en cada ámbito, diciembre abierto
select ambito, ref_id,
       bool_or(anio = 2026 and mes = 11) as noviembre_cerrado,
       bool_or(anio = 2026 and mes = 12) as diciembre_cerrado,
       count(*) as meses_cerrados
from public.cie_cierres
group by ambito, ref_id
order by ambito, ref_id;
