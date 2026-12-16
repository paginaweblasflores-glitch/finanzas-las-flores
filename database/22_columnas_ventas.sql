-- =====================================================================
-- 22 · Administración: crear, renombrar y quitar puntos de venta
-- ---------------------------------------------------------------------
-- Cada administración maneja las columnas de su hoja de ventas (solo de
-- su empresa). Quitar una columna no borra nada: deja de aparecer desde el
-- mes siguiente y sus ventas pasadas se siguen viendo en sus meses.
-- Requiere 17. Se puede repetir.
-- =====================================================================
drop policy if exists adm_puntos_crear on public.adm_puntos_venta;
create policy adm_puntos_crear on public.adm_puntos_venta for insert to authenticated
  with check (negocio_id = seg_mi_negocio());

drop policy if exists adm_puntos_cambiar on public.adm_puntos_venta;
create policy adm_puntos_cambiar on public.adm_puntos_venta for update to authenticated
  using (negocio_id = seg_mi_negocio())
  with check (negocio_id = seg_mi_negocio());

select 'columnas de ventas listas' as estado;
