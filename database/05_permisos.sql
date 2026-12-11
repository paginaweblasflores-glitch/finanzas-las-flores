-- =====================================================================
-- 05 · Permisos de tablas para usuarios con sesión
-- ---------------------------------------------------------------------
-- Los proyectos nuevos de Supabase ya no dan permisos automáticos sobre
-- las tablas al rol "authenticated". Sin esto, el sistema responde
-- "permission denied for table org_perfiles" después de iniciar sesión.
--
-- Estos GRANT solo abren la puerta: QUÉ filas ve o cambia cada usuario
-- lo siguen decidiendo las políticas RLS del archivo 01 (por ejemplo,
-- nadie puede borrar movimientos porque no hay política de borrado).
-- El rol "anon" (sin sesión) NO recibe acceso a ninguna tabla.
--
-- Se puede ejecutar varias veces sin problema.
-- =====================================================================

grant usage on schema public to authenticated;

grant select, insert, update, delete on
  public.org_negocios,
  public.org_perfiles,
  public.fin_lineas_pyg,
  public.fin_cuentas,
  public.fin_categorias,
  public.fin_subcategorias,
  public.fin_parametros,
  public.fin_movimientos,
  public.fin_cierres,
  public.fin_pyg_historico,
  public.fin_auditoria,
  public.seg_accesos
to authenticated;

grant select on public.fin_v_saldos to authenticated;

-- Contadores de los id autonuméricos (necesarios para insertar)
grant usage, select on all sequences in schema public to authenticated;

-- Funciones que usa el sistema (reportes, confirmar entregas, registro de accesos)
grant execute on all functions in schema public to authenticated;

-- Verificación: todo debe salir "true" (salvo insertar en fin_v_saldos, que es solo lectura)
select t as tabla,
       has_table_privilege('authenticated', 'public.' || t, 'select') as puede_leer,
       has_table_privilege('authenticated', 'public.' || t, 'insert') as puede_insertar
from unnest(array[
  'org_negocios','org_perfiles','fin_lineas_pyg','fin_cuentas','fin_categorias','fin_subcategorias',
  'fin_parametros','fin_movimientos','fin_cierres','fin_pyg_historico','fin_auditoria','seg_accesos','fin_v_saldos'
]) as t;
