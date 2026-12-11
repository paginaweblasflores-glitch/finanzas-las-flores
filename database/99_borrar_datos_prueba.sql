-- =====================================================================
-- 99_borrar_datos_prueba.sql · Deja el sistema limpio después de probar
-- Borra SOLO lo marcado como prueba (es_prueba = true), los accesos de
-- prueba y la auditoría de esos movimientos. Usuarios, negocios, cuentas
-- y conceptos se conservan. Los saldos iniciales vuelven a 0.
-- =====================================================================

-- Movimientos creados a mano durante las pruebas (desde la app) también
-- se pueden borrar descomentando la siguiente línea:
-- update public.fin_movimientos set es_prueba = true;

delete from public.fin_auditoria
where movimiento_id in (select id from public.fin_movimientos where es_prueba);

-- Primero los que dependen de otro (comisiones ligadas a una venta)
delete from public.fin_movimientos where es_prueba and origen_id is not null;
delete from public.fin_movimientos where es_prueba;
delete from public.fin_pyg_historico where es_prueba;
delete from public.fin_cierres;
delete from public.seg_accesos;
update public.fin_cuentas set saldo_inicial = 0;

-- Verificación: todo en 0
select 'movimientos de prueba' as dato, count(*) as restantes from public.fin_movimientos where es_prueba
union all select 'historial de prueba', count(*) from public.fin_pyg_historico where es_prueba
union all select 'accesos', count(*) from public.seg_accesos;
