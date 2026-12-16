-- =====================================================================
-- 21 · Administración: la clave abre solo la celda que se corrige
-- ---------------------------------------------------------------------
-- Cambia el 20: la clave ya no abre el mes por 15 minutos. Cada cambio de
-- un mes cerrado lleva su clave; el sistema abre la base un instante para
-- ese guardado y la vuelve a cerrar. Requiere 20. Se puede repetir.
-- =====================================================================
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
  -- Solo el tiempo de un guardado; el sistema la cierra apenas termina
  update seg_claves_correccion set adm_edicion_hasta = now() + interval '30 seconds' where perfil_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.adm_cerrar_edicion()
returns void
language sql security definer set search_path = public
as $$
  update seg_claves_correccion set adm_edicion_hasta = null where perfil_id = auth.uid()
$$;

revoke execute on function public.adm_cerrar_edicion() from public, anon;
grant execute on function public.adm_cerrar_edicion() to authenticated;

-- Cierra cualquier edición que haya quedado abierta con la versión anterior
update public.seg_claves_correccion set adm_edicion_hasta = null where adm_edicion_hasta is not null;

select 'clave por celda lista' as estado;
