-- =====================================================================
-- 13 · VELOCIDAD DE LAS CONSULTAS
-- Se puede ejecutar más de una vez. No cambia datos ni permisos: cada usuario ve exactamente lo mismo que antes.
--
-- Las reglas de seguridad preguntaban el rol del usuario UNA VEZ POR CADA FILA. Escritas como (select …),
-- la base lo pregunta una sola vez por consulta.
-- =====================================================================
begin;

-- Movimientos
alter policy fin_mov_leer on public.fin_movimientos using (
  (select seg_es_gerente())
  or ((select seg_rol()) = 'flujo_mayor' and flujo = 'mayor')
  or ((select seg_rol()) = 'flujo_menor' and (
        (flujo = 'menor' and cuenta_id in (select seg_mis_cuentas()))
        or cuenta_destino_id in (select seg_mis_cuentas())
     ))
);

-- Catálogos: todos leen, solo gerencia modifica (con la configuración abierta)
do $$
declare
  t text;
begin
  foreach t in array array['org_negocios', 'fin_lineas_pyg', 'fin_cuentas', 'fin_categorias', 'fin_subcategorias', 'fin_parametros', 'fin_cierres']
  loop
    execute format('alter policy %I on public.%I using ((select seg_rol()) is not null)', t || '_leer', t);
    execute format('alter policy %I on public.%I using ((select seg_configuracion_abierta())) with check ((select seg_configuracion_abierta()))', t || '_gerencia', t);
  end loop;
end;
$$;
alter policy org_perfiles_leer on public.org_perfiles using ((select seg_rol()) is not null);
alter policy org_perfiles_gerencia on public.org_perfiles using ((select seg_configuracion_abierta())) with check ((select seg_configuracion_abierta()));

-- Historial, cambios, accesos y avisos
alter policy fin_hist_gerencia on public.fin_pyg_historico using ((select seg_es_gerente())) with check ((select seg_es_gerente()));
alter policy fin_aud_gerencia on public.fin_auditoria using ((select seg_es_gerente()));
alter policy seg_accesos_leer on public.seg_accesos using ((select seg_es_gerente()) or usuario_id = (select auth.uid()));
alter policy seg_accesos_gerencia on public.seg_accesos using ((select seg_es_gerente())) with check ((select seg_es_gerente()));
alter policy org_notif_propias on public.org_notificaciones_vistas using (perfil_id = (select auth.uid())) with check (perfil_id = (select auth.uid()));

commit;

-- Estadísticas al día para que la base elija bien los índices
analyze public.fin_movimientos;

-- Verificación: reglas que todavía preguntan por cada fila (0 esperado)
select 'reglas lentas (0 esperado)' as dato, count(*) as valor
from pg_policies
where schemaname = 'public'
  and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'SELECT [a-z_.]+\(\)', '', 'g') ~ '(seg_rol|seg_es_gerente|seg_configuracion_abierta|uid)\(\)';
