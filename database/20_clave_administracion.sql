-- =====================================================================
-- 20 · Administración: meses pasados solo con la clave de corrección
-- ---------------------------------------------------------------------
-- En el mes en curso Betsy y Gisela registran libremente. Para cambiar
-- ventas, metas o planilla de un mes anterior escriben su clave de
-- corrección (la misma de los flujos; al inicio 1980): la edición queda
-- abierta 15 minutos. La base lo exige, no solo la pantalla.
-- Los SQL que se ejecutan en Supabase (sin usuario) no se ven afectados.
-- Requiere 11 y 17. Se puede repetir.
-- =====================================================================
alter table public.seg_claves_correccion add column if not exists adm_edicion_hasta timestamptz;

-- ¿El mes ya terminó? (hora de Lima)
create or replace function public.adm_mes_pasado(p_anio int, p_mes int)
returns boolean
language sql stable
as $$
  select make_date(p_anio, p_mes, 1) < date_trunc('month', now() at time zone 'America/Lima')::date
$$;

-- Hasta qué hora tiene abierta la edición de meses pasados el usuario con sesión (null: cerrada)
create or replace function public.adm_edicion_abierta()
returns timestamptz
language sql stable security definer set search_path = public
as $$
  select adm_edicion_hasta from seg_claves_correccion where perfil_id = auth.uid() and adm_edicion_hasta > now()
$$;

-- Abre la edición de meses pasados por 15 minutos con la clave de corrección
create or replace function public.adm_abrir_edicion(p_clave text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_error text;
begin
  if coalesce(seg_rol(), '') <> 'administracion' then
    return jsonb_build_object('error', 'Solo administración registra ventas y planillas.');
  end if;
  v_error := seg_revisar_clave(p_clave);
  if v_error is not null then return jsonb_build_object('error', v_error); end if;
  update seg_claves_correccion set adm_edicion_hasta = now() + interval '15 minutes' where perfil_id = auth.uid();
  return jsonb_build_object('ok', true, 'hasta', now() + interval '15 minutes');
end;
$$;

-- Guardia de las tres tablas: un mes pasado no cambia sin la edición abierta
create or replace function public.adm_revisar_mes()
returns trigger
language plpgsql
as $$
declare
  v_pasado boolean := false;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  if tg_table_name = 'adm_ventas' then
    if tg_op <> 'INSERT' then v_pasado := adm_mes_pasado(extract(year from old.fecha)::int, extract(month from old.fecha)::int); end if;
    if tg_op <> 'DELETE' then v_pasado := v_pasado or adm_mes_pasado(extract(year from new.fecha)::int, extract(month from new.fecha)::int); end if;
  else
    if tg_op <> 'INSERT' then v_pasado := adm_mes_pasado(old.anio, old.mes); end if;
    if tg_op <> 'DELETE' then v_pasado := v_pasado or adm_mes_pasado(new.anio, new.mes); end if;
  end if;
  if v_pasado and adm_edicion_abierta() is null then
    raise exception 'Mes cerrado: escriba su clave de corrección para cambiarlo.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists adm_revisar_mes on public.adm_ventas;
create trigger adm_revisar_mes before insert or update or delete on public.adm_ventas for each row execute function public.adm_revisar_mes();
drop trigger if exists adm_revisar_mes on public.adm_metas;
create trigger adm_revisar_mes before insert or update or delete on public.adm_metas for each row execute function public.adm_revisar_mes();
drop trigger if exists adm_revisar_mes on public.adm_planilla;
create trigger adm_revisar_mes before insert or update or delete on public.adm_planilla for each row execute function public.adm_revisar_mes();

revoke execute on function public.adm_edicion_abierta(), public.adm_abrir_edicion(text) from public, anon;
grant execute on function public.adm_mes_pasado(int, int), public.adm_edicion_abierta(), public.adm_abrir_edicion(text) to authenticated;

-- Verificación: noviembre ya pasó (true), diciembre en curso (false)
select public.adm_mes_pasado(2026, 11) as noviembre_cerrado, public.adm_mes_pasado(2026, 12) as diciembre_cerrado;
