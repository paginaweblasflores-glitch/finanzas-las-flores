-- =====================================================================
-- 54 · Score Card: clientes por mes y ventas por mes de cada empresa
-- ---------------------------------------------------------------------
-- adm_clientes: clientes atendidos cada mes; los registra administración.
--   Un mes cerrado se completa sin clave si estaba vacío; corregir lo ya
--   escrito pide la clave y queda en el historial de cambios.
-- adm_ventas_por_mes: suma las ventas del día por mes y punto de venta,
--   para no traer cada día a la pantalla.
-- Requiere 23, 31 y 47. Se puede repetir.
-- =====================================================================
begin;

create table if not exists public.adm_clientes (
  negocio_id      smallint not null references public.org_negocios (id),
  anio            smallint not null check (anio between 2000 and 2100),
  mes             smallint not null check (mes between 1 and 12),
  clientes        integer  not null check (clientes between 1 and 1000000),
  actualizado_por uuid references public.org_perfiles (id),
  actualizado_en  timestamptz not null default now(),
  primary key (negocio_id, anio, mes)
);

alter table public.adm_clientes enable row level security;
drop policy if exists adm_clientes_leer on public.adm_clientes;
create policy adm_clientes_leer on public.adm_clientes for select to authenticated
  using ((select seg_es_gerente()) or negocio_id = (select seg_mi_negocio()));
drop policy if exists adm_clientes_escribir on public.adm_clientes;
create policy adm_clientes_escribir on public.adm_clientes for all to authenticated
  using (negocio_id = (select seg_mi_negocio()))
  with check (negocio_id = (select seg_mi_negocio()) and actualizado_por = (select auth.uid()));
grant select, insert, update, delete on public.adm_clientes to authenticated;

-- Mes cerrado: lo ya escrito no cambia sin la clave
create or replace function public.adm_revisar_clientes()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if (adm_mes_pasado(old.anio, old.mes) or (tg_op = 'UPDATE' and adm_mes_pasado(new.anio, new.mes))) and adm_edicion_abierta() is null then
    raise exception 'Mes cerrado: escriba su clave de corrección para cambiarlo.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists adm_revisar_clientes on public.adm_clientes;
create trigger adm_revisar_clientes before update or delete on public.adm_clientes for each row execute function public.adm_revisar_clientes();

-- Historial de correcciones
alter table public.adm_correcciones drop constraint if exists adm_correcciones_hoja_check;
alter table public.adm_correcciones add constraint adm_correcciones_hoja_check check (hoja in ('ventas', 'metas', 'planilla', 'clientes'));

create or replace function public.adm_registrar_clientes()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_nuevo text := case when tg_op = 'UPDATE' then new.clientes::text end;
begin
  if auth.uid() is null or not adm_mes_pasado(old.anio, old.mes) or old.clientes::text is not distinct from v_nuevo then return null; end if;
  insert into adm_correcciones (negocio_id, hoja, anio, mes, fila, campo, antes, despues, usuario_id)
  values (old.negocio_id, 'clientes', old.anio, old.mes, 'CLIENTES DEL MES', 'clientes', old.clientes::text, v_nuevo, auth.uid());
  return null;
end;
$$;
drop trigger if exists adm_registrar_clientes on public.adm_clientes;
create trigger adm_registrar_clientes after update or delete on public.adm_clientes for each row execute function public.adm_registrar_clientes();

-- Ventas por mes y punto de venta (respeta los permisos de quien consulta)
create or replace function public.adm_ventas_por_mes(p_negocio smallint)
returns table (anio int, mes int, punto_id smallint, total numeric)
language sql stable security invoker set search_path = public
as $$
  select extract(year from v.fecha)::int, extract(month from v.fecha)::int, v.punto_id::smallint, sum(v.importe)
  from adm_ventas v
  where v.punto_id in (select p.id from adm_puntos_venta p where p.negocio_id = p_negocio)
  group by 1, 2, 3
  order by 1, 2, 3
$$;
revoke execute on function public.adm_ventas_por_mes(smallint) from public, anon;
grant execute on function public.adm_ventas_por_mes(smallint) to authenticated;

commit;

select 'score card listo' as estado;
