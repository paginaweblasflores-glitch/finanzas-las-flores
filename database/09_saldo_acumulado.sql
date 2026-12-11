-- =====================================================================
-- 09 · Saldo acumulado del flujo mayor (tabla tipo Excel de la Sra. Ivi)
-- ---------------------------------------------------------------------
-- 1. fin_saldo_al(fecha): saldo de cada cuenta ANTES de esa fecha. Con él
--    la tabla parte del saldo al inicio del mes y va sumando fila por fila,
--    igual que la columna «Saldo» del Excel.
-- 2. Datos de PRUEBA del 1 al 11 de diciembre de 2026 en el flujo mayor
--    (ventas, Culqi/Yape, entregas a cajas, pagos). Inventados, solo para
--    ver la tabla funcionando. Quedan con es_prueba = true y se borran con
--    99_borrar_datos_prueba.sql.
-- Se puede ejecutar varias veces: borra y vuelve a crear solo esos datos.
-- =====================================================================

-- 1. Saldo de cada cuenta antes de una fecha (respeta RLS)
create or replace function public.fin_saldo_al(p_fecha date)
returns table (cuenta_id smallint, saldo numeric)
language sql stable security invoker set search_path = public
as $$
  select
    c.id,
    c.saldo_inicial
      + coalesce(sum(case when m.cuenta_id = c.id and m.tipo = 'ingreso' then m.importe end), 0)
      - coalesce(sum(case when m.cuenta_id = c.id and m.tipo = 'egreso' then m.importe end), 0)
      - coalesce(sum(case when m.cuenta_id = c.id and m.tipo = 'transferencia' and m.estado <> 'rechazado' then m.importe end), 0)
      + coalesce(sum(case when m.cuenta_destino_id = c.id and m.estado = 'confirmado' then m.importe end), 0)
  from fin_cuentas c
  left join fin_movimientos m
    on (m.cuenta_id = c.id or m.cuenta_destino_id = c.id) and not m.anulado and m.fecha < p_fecha
  group by c.id, c.saldo_inicial
$$;

grant execute on function public.fin_saldo_al(date) to authenticated;

-- 2. Datos de prueba de diciembre 2026 (flujo mayor)
delete from public.fin_auditoria
where movimiento_id in (
  select id from public.fin_movimientos
  where es_prueba and flujo = 'mayor' and fecha between '2026-12-01' and '2026-12-31'
);
delete from public.fin_movimientos
where es_prueba and flujo = 'mayor' and fecha between '2026-12-01' and '2026-12-31';

insert into public.fin_movimientos
  (fecha, flujo, tipo, negocio_id, cuenta_id, cuenta_destino_id, subcategoria_id, medio_pago,
   descripcion, responsable, comprobante, importe, estado, es_prueba, creado_por)
select v.fecha::date, 'mayor', v.tipo, n.id, c.id, d.id, s.id, v.medio, v.descr, v.resp, v.comp,
       v.importe, v.estado, true, (select id from public.org_perfiles where usuario = 'ivi')
from (values
  ('2026-12-01', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6801', 3500, 'confirmado'),
  ('2026-12-01', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1601', 5200, 'confirmado'),
  ('2026-12-01', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5101', 3496, 'confirmado'),
  ('2026-12-01', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5101', 355, 'confirmado'),
  ('2026-12-01', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5101', 12.78, 'confirmado'),
  ('2026-12-01', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5101', 308, 'confirmado'),
  ('2026-12-01', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5102', 5065, 'confirmado'),
  ('2026-12-01', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5102', 865, 'confirmado'),
  ('2026-12-01', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5102', 31.14, 'confirmado'),
  ('2026-12-01', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5102', 649, 'confirmado'),
  ('2026-12-01', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5103', 515, 'confirmado'),
  ('2026-12-01', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5104', 1086, 'confirmado'),
  ('2026-12-01', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4301', 1371, 'confirmado'),
  ('2026-12-01', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4301', 311, 'confirmado'),
  ('2026-12-01', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4301', 11.2, 'confirmado'),
  ('2026-12-01', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4302', 1451, 'confirmado'),
  ('2026-12-01', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4302', 285, 'confirmado'),
  ('2026-12-01', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4302', 10.26, 'confirmado'),
  ('2026-12-01', 'egreso', 'las-flores', 'Efectivo Consorcio', null, 'Gerencia', 'Ivinovith', 'efectivo', null, null, 'E-6818', 15000, 'confirmado'),
  ('2026-12-01', 'egreso', 'las-flores', 'Efectivo Consorcio', null, 'Gerencia', 'Gloria H.', 'efectivo', null, null, 'E-6819', 6000, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6802', 1500, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'BCP 01 · Las Flores', 'Efectivo Consorcio', null, null, 'transferencia', 'Retiro de banco', null, 'I-5105', 6400, 'confirmado'),
  ('2026-12-02', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5106', 1730, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5106', 363, 'confirmado'),
  ('2026-12-02', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5106', 13.07, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5106', 374, 'confirmado'),
  ('2026-12-02', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5107', 4745, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5107', 350, 'confirmado'),
  ('2026-12-02', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5107', 12.6, 'confirmado'),
  ('2026-12-02', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5107', 540, 'confirmado'),
  ('2026-12-02', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5108', 305, 'confirmado'),
  ('2026-12-02', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5109', 1002, 'confirmado'),
  ('2026-12-02', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4303', 893, 'confirmado'),
  ('2026-12-02', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4303', 167, 'confirmado'),
  ('2026-12-02', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4303', 6.01, 'confirmado'),
  ('2026-12-02', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4304', 1063, 'confirmado'),
  ('2026-12-02', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4304', 188, 'confirmado'),
  ('2026-12-02', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4304', 6.77, 'confirmado'),
  ('2026-12-02', 'egreso', 'las-flores', 'Efectivo Consorcio', null, 'Administración', 'Mijail R.', 'efectivo', null, null, 'E-6820', 4500, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6803', 7400, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6804', 3750, 'confirmado'),
  ('2026-12-03', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1602', 4400, 'confirmado'),
  ('2026-12-03', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5110', 4455, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5110', 775, 'confirmado'),
  ('2026-12-03', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5110', 27.9, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5110', 158, 'confirmado'),
  ('2026-12-03', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5111', 4361, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5111', 598, 'confirmado'),
  ('2026-12-03', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5111', 21.53, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5111', 171, 'confirmado'),
  ('2026-12-03', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5112', 585, 'confirmado'),
  ('2026-12-03', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5113', 1050, 'confirmado'),
  ('2026-12-03', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4305', 848, 'confirmado'),
  ('2026-12-03', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4305', 207, 'confirmado'),
  ('2026-12-03', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4305', 7.45, 'confirmado'),
  ('2026-12-03', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4306', 1186, 'confirmado'),
  ('2026-12-03', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4306', 132, 'confirmado'),
  ('2026-12-03', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4306', 4.75, 'confirmado'),
  ('2026-12-03', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BBVA · Las Flores', null, null, 'transferencia', 'Depósito a banco', null, 'I-5114', 8900, 'confirmado'),
  ('2026-12-04', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6805', 6900, 'confirmado'),
  ('2026-12-04', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5115', 4311, 'confirmado'),
  ('2026-12-04', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5115', 627, 'confirmado'),
  ('2026-12-04', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5115', 22.57, 'confirmado'),
  ('2026-12-04', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5115', 452, 'confirmado'),
  ('2026-12-04', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5116', 3288, 'confirmado'),
  ('2026-12-04', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5116', 682, 'confirmado'),
  ('2026-12-04', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5116', 24.55, 'confirmado'),
  ('2026-12-04', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5116', 172, 'confirmado'),
  ('2026-12-04', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5117', 504, 'confirmado'),
  ('2026-12-04', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5118', 1099, 'confirmado'),
  ('2026-12-04', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4307', 1385, 'confirmado'),
  ('2026-12-04', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4307', 315, 'confirmado'),
  ('2026-12-04', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4307', 11.34, 'confirmado'),
  ('2026-12-04', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4308', 488, 'confirmado'),
  ('2026-12-04', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4308', 277, 'confirmado'),
  ('2026-12-04', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4308', 9.97, 'confirmado'),
  ('2026-12-04', 'egreso', 'las-flores', 'BBVA · Las Flores', null, 'Financiero', 'Cuotas de préstamo bancario', 'transferencia', 'Cuota 18/36 BBVA', null, 'E-6821', 8420.55, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6806', 4000, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6807', 7350, 'confirmado'),
  ('2026-12-05', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1603', 5350, 'confirmado'),
  ('2026-12-05', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5119', 2459, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5119', 680, 'confirmado'),
  ('2026-12-05', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5119', 24.48, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5119', 570, 'confirmado'),
  ('2026-12-05', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5120', 3501, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5120', 780, 'confirmado'),
  ('2026-12-05', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5120', 28.08, 'confirmado'),
  ('2026-12-05', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5120', 105, 'confirmado'),
  ('2026-12-05', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5121', 594, 'confirmado'),
  ('2026-12-05', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5122', 729, 'confirmado'),
  ('2026-12-05', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4309', 514, 'confirmado'),
  ('2026-12-05', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4309', 85, 'confirmado'),
  ('2026-12-05', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4309', 3.06, 'confirmado'),
  ('2026-12-05', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4310', 1321, 'confirmado'),
  ('2026-12-05', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4310', 112, 'confirmado'),
  ('2026-12-05', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4310', 4.03, 'confirmado'),
  ('2026-12-05', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Préstamos recibidos', 'Préstamos familia', 'efectivo', 'IVI Nº 41', null, 'I-5147', 5000, 'confirmado'),
  ('2026-12-06', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6808', 4500, 'confirmado'),
  ('2026-12-06', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6809', 2400, 'confirmado'),
  ('2026-12-06', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5123', 3374, 'confirmado'),
  ('2026-12-06', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5123', 484, 'confirmado'),
  ('2026-12-06', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5123', 17.42, 'confirmado'),
  ('2026-12-06', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5123', 204, 'confirmado'),
  ('2026-12-06', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4311', 1185, 'confirmado'),
  ('2026-12-06', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4311', 300, 'confirmado'),
  ('2026-12-06', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4311', 10.8, 'confirmado'),
  ('2026-12-06', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4312', 1367, 'confirmado'),
  ('2026-12-06', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4312', 188, 'confirmado'),
  ('2026-12-06', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4312', 6.77, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6810', 5750, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6811', 3450, 'confirmado'),
  ('2026-12-07', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1604', 5500, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'BCP 01 · Las Flores', 'Efectivo Consorcio', null, null, 'transferencia', 'Retiro de banco', null, 'I-5124', 7600, 'confirmado'),
  ('2026-12-07', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5125', 4049, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5125', 763, 'confirmado'),
  ('2026-12-07', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5125', 27.47, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5125', 570, 'confirmado'),
  ('2026-12-07', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5126', 4696, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5126', 661, 'confirmado'),
  ('2026-12-07', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5126', 23.8, 'confirmado'),
  ('2026-12-07', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5126', 523, 'confirmado'),
  ('2026-12-07', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5127', 403, 'confirmado'),
  ('2026-12-07', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5128', 801, 'confirmado'),
  ('2026-12-07', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4313', 800, 'confirmado'),
  ('2026-12-07', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4313', 64, 'confirmado'),
  ('2026-12-07', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4313', 2.3, 'confirmado'),
  ('2026-12-07', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4314', 317, 'confirmado'),
  ('2026-12-07', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4314', 136, 'confirmado'),
  ('2026-12-07', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4314', 4.9, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6812', 6600, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6813', 4800, 'confirmado'),
  ('2026-12-08', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5129', 5196, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5129', 751, 'confirmado'),
  ('2026-12-08', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5129', 27.04, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5129', 448, 'confirmado'),
  ('2026-12-08', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5130', 5174, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5130', 454, 'confirmado'),
  ('2026-12-08', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5130', 16.34, 'confirmado'),
  ('2026-12-08', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5130', 346, 'confirmado'),
  ('2026-12-08', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5131', 654, 'confirmado'),
  ('2026-12-08', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5132', 997, 'confirmado'),
  ('2026-12-08', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4315', 1205, 'confirmado'),
  ('2026-12-08', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4315', 314, 'confirmado'),
  ('2026-12-08', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4315', 11.3, 'confirmado'),
  ('2026-12-08', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4316', 1139, 'confirmado'),
  ('2026-12-08', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4316', 77, 'confirmado'),
  ('2026-12-08', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4316', 2.77, 'confirmado'),
  ('2026-12-08', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Impuestos y tributos', 'SUNAT', 'transferencia', 'IGV y renta noviembre', null, 'E-6822', 7385, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6814', 3500, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6815', 4400, 'confirmado'),
  ('2026-12-09', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1605', 2600, 'confirmado'),
  ('2026-12-09', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5133', 3195, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5133', 777, 'confirmado'),
  ('2026-12-09', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5133', 27.97, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5133', 345, 'confirmado'),
  ('2026-12-09', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5134', 3255, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5134', 437, 'confirmado'),
  ('2026-12-09', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5134', 15.73, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5134', 515, 'confirmado'),
  ('2026-12-09', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5135', 672, 'confirmado'),
  ('2026-12-09', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5136', 990, 'confirmado'),
  ('2026-12-09', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4317', 381, 'confirmado'),
  ('2026-12-09', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4317', 196, 'confirmado'),
  ('2026-12-09', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4317', 7.06, 'confirmado'),
  ('2026-12-09', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4318', 1270, 'confirmado'),
  ('2026-12-09', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4318', 249, 'confirmado'),
  ('2026-12-09', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4318', 8.96, 'confirmado'),
  ('2026-12-09', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BBVA · Las Flores', null, null, 'transferencia', 'Depósito a banco', null, 'I-5137', 6200, 'confirmado'),
  ('2026-12-09', 'egreso', 'las-flores', 'Efectivo Consorcio', null, 'Pago de préstamos', 'Préstamos familia', 'efectivo', 'IVI Nº 38', null, 'E-6823', 3000, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6816', 6250, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'BCP 01 · Las Flores', 'Efectivo Consorcio', null, null, 'transferencia', 'Retiro de banco', null, 'I-5138', 7900, 'confirmado'),
  ('2026-12-10', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5139', 3084, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5139', 399, 'confirmado'),
  ('2026-12-10', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5139', 14.36, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5139', 540, 'confirmado'),
  ('2026-12-10', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5140', 5153, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5140', 264, 'confirmado'),
  ('2026-12-10', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5140', 9.5, 'confirmado'),
  ('2026-12-10', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5140', 174, 'confirmado'),
  ('2026-12-10', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5141', 300, 'confirmado'),
  ('2026-12-10', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5142', 962, 'confirmado'),
  ('2026-12-10', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4319', 1439, 'confirmado'),
  ('2026-12-10', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4319', 102, 'confirmado'),
  ('2026-12-10', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4319', 3.67, 'confirmado'),
  ('2026-12-10', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4320', 1499, 'confirmado'),
  ('2026-12-10', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4320', 161, 'confirmado'),
  ('2026-12-10', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4320', 5.8, 'confirmado'),
  ('2026-12-10', 'egreso', 'las-flores', 'BBVA · Las Flores', null, 'Financiero', 'Comisiones bancarias', 'transferencia', 'Mantenimiento de cuenta', null, 'E-6824', 35, 'confirmado'),
  ('2026-12-10', 'ingreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Ventas', 'Hotel', 'transferencia', 'Reserva por depósito', null, 'ISE-4323', 1250, 'confirmado'),
  ('2026-12-11', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'Caja Las Flores', null, null, 'efectivo', 'Entrega a caja menor', 'Flor', 'E-6817', 2250, 'pendiente'),
  ('2026-12-11', 'transferencia', 'umaru', 'Efectivo Consorcio', 'Caja Hotel Umaru', null, null, 'efectivo', 'Entrega a caja menor', 'Nayeli', 'ESE-1606', 5950, 'confirmado'),
  ('2026-12-11', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 1', 'efectivo', null, 'Paola', 'I-5143', 1582, 'confirmado'),
  ('2026-12-11', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5143', 809, 'confirmado'),
  ('2026-12-11', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5143', 29.12, 'confirmado'),
  ('2026-12-11', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5143', 354, 'confirmado'),
  ('2026-12-11', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Oficina 2', 'efectivo', null, 'Melisa', 'I-5144', 4138, 'confirmado'),
  ('2026-12-11', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'I-5144', 615, 'confirmado'),
  ('2026-12-11', 'egreso', 'las-flores', 'BCP 01 · Las Flores', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'I-5144', 22.14, 'confirmado'),
  ('2026-12-11', 'transferencia', 'las-flores', 'Efectivo Consorcio', 'BCP 01 · Las Flores', null, null, 'yape', 'Cobros por Yape', null, 'I-5144', 238, 'confirmado'),
  ('2026-12-11', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'SJB Comedor', 'efectivo', null, null, 'I-5145', 302, 'confirmado'),
  ('2026-12-11', 'ingreso', 'las-flores', 'Efectivo Consorcio', null, 'Ventas', 'Cafetín SJB', 'efectivo', null, null, 'I-5146', 820, 'confirmado'),
  ('2026-12-11', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Restaurante', 'efectivo', null, 'Robert', 'ISE-4321', 1444, 'confirmado'),
  ('2026-12-11', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4321', 311, 'confirmado'),
  ('2026-12-11', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4321', 11.2, 'confirmado'),
  ('2026-12-11', 'ingreso', 'umaru', 'Efectivo Consorcio', null, 'Ventas', 'Hotel', 'efectivo', null, 'Jose', 'ISE-4322', 526, 'confirmado'),
  ('2026-12-11', 'transferencia', 'umaru', 'Efectivo Consorcio', 'BCP 03 · Hotel Umaru', null, null, 'tarjeta', 'Ventas con tarjeta (Culqi)', null, 'ISE-4322', 174, 'confirmado'),
  ('2026-12-11', 'egreso', 'umaru', 'BCP 03 · Hotel Umaru', null, 'Comisiones de cobro', 'Culqi', 'tarjeta', 'Comisión Culqi 3.6%', null, 'ISE-4322', 6.26, 'confirmado')
) as v(fecha, tipo, negocio, cuenta, destino, categoria, detalle, medio, descr, resp, comp, importe, estado)
join public.org_negocios n on n.codigo = v.negocio
join public.fin_cuentas c on c.nombre = v.cuenta
left join public.fin_cuentas d on d.nombre = v.destino
left join public.fin_categorias k on k.nombre = v.categoria and k.flujo = 'mayor' and k.tipo = v.tipo
left join public.fin_subcategorias s on s.categoria_id = k.id and s.nombre = v.detalle;

-- Verificación
select 'movimientos de prueba en diciembre' as dato, count(*)::text as valor, '207 esperados' as referencia
from public.fin_movimientos where es_prueba and flujo = 'mayor' and fecha between '2026-12-01' and '2026-12-31'
union all
select 'saldo del efectivo al 1/12/2026', round(s.saldo, 2)::text, 'debe salir un número (no error)'
from public.fin_saldo_al('2026-12-01') s join public.fin_cuentas c on c.id = s.cuenta_id
where c.nombre = 'Efectivo Consorcio';
