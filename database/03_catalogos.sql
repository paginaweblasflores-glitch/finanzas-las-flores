-- =====================================================================
-- 03_catalogos.sql · Negocios, cuentas, conceptos y parámetros
-- Basado en las hojas DEFINICIONES de los Excel de flujo mayor y menor.
-- Ejecutar después de 02_seed.sql. Se puede volver a ejecutar.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Negocios
-- ---------------------------------------------------------------------
insert into public.org_negocios (codigo, nombre, descripcion, color, orden) values
  ('las-flores', 'Restaurante Las Flores', 'Corporación · Conchopata', '#D7263D', 1),
  ('umaru',      'Hotel Umaru',            'Hotel y restaurante · Santa Elena', '#1D6FD8', 2),
  ('mamina',     'Restobar Mamina',        'Restobar', '#F08A24', 3)
on conflict (codigo) do update
  set nombre = excluded.nombre, descripcion = excluded.descripcion, color = excluded.color, orden = excluded.orden;

-- ---------------------------------------------------------------------
-- Cuentas (cajas y bancos). Saldo inicial en 0: se ajusta en Configuración.
-- ---------------------------------------------------------------------
insert into public.fin_cuentas (nombre, tipo, flujo, moneda, negocio_id, orden)
select v.nombre, v.tipo, v.flujo, v.moneda, n.id, v.orden
from (values
  ('Efectivo Consorcio',          'efectivo', 'mayor', 'PEN', 'las-flores', 1),
  ('BCP 01 · Las Flores',         'banco',    'mayor', 'PEN', 'las-flores', 2),
  ('BBVA · Las Flores',           'banco',    'mayor', 'PEN', 'las-flores', 3),
  ('BCP 03 · Hotel Umaru',        'banco',    'mayor', 'PEN', 'umaru',      4),
  ('BCP Dólares · Hotel Umaru',   'banco',    'mayor', 'USD', 'umaru',      5),
  ('B. Nación · Detracciones',    'banco',    'mayor', 'PEN', 'las-flores', 6),
  ('BBVA · Maminita',             'banco',    'mayor', 'PEN', 'mamina',     7),
  ('Efectivo Dólares',            'efectivo', 'mayor', 'USD', 'las-flores', 8),
  ('Caja Conchopata',             'caja_menor', 'menor', 'PEN', 'las-flores', 20),
  ('Caja Santa Elena',            'caja_menor', 'menor', 'PEN', 'umaru',      21)
) as v(nombre, tipo, flujo, moneda, negocio, orden)
join public.org_negocios n on n.codigo = v.negocio
on conflict (nombre) do update
  set tipo = excluded.tipo, flujo = excluded.flujo, moneda = excluded.moneda,
      negocio_id = excluded.negocio_id, orden = excluded.orden;

-- Flor es la responsable de la caja Conchopata
update public.fin_cuentas
   set responsable_id = (select id from public.org_perfiles where usuario = 'flor')
 where nombre = 'Caja Conchopata';

-- ---------------------------------------------------------------------
-- Conceptos y detalles
-- ---------------------------------------------------------------------
create or replace function pg_temp.concepto(
  p_flujo text, p_tipo text, p_categoria text, p_icono text, p_orden smallint,
  p_detalles text[], p_lineas text[]
)
returns void
language plpgsql
as $$
declare
  v_cat integer;
  i integer;
begin
  insert into public.fin_categorias (flujo, tipo, nombre, icono, orden)
  values (p_flujo, p_tipo, p_categoria, p_icono, p_orden)
  on conflict (flujo, tipo, nombre) do update set icono = excluded.icono, orden = excluded.orden
  returning id into v_cat;

  for i in 1 .. array_length(p_detalles, 1) loop
    insert into public.fin_subcategorias (categoria_id, nombre, linea_pyg, orden)
    values (v_cat, p_detalles[i], p_lineas[least(i, array_length(p_lineas, 1))], i)
    on conflict (categoria_id, nombre) do nothing;
  end loop;
end;
$$;

-- ===== FLUJO MAYOR · INGRESOS =====
select pg_temp.concepto('mayor', 'ingreso', 'Ventas', 'store', 1::smallint,
  array['Oficina 1', 'Oficina 2', 'Restaurante', 'Hotel', 'SJB Comedor', 'Cafetín SJB', 'Breaks', 'Ferias', 'María Romero', 'Restobar Mamina'],
  array['ventas']);
select pg_temp.concepto('mayor', 'ingreso', 'Ingresos extra', 'sparkles', 2::smallint,
  array['Ingresos extra', 'Ajuste de caja'],
  array['otros_ingresos']);
select pg_temp.concepto('mayor', 'ingreso', 'Préstamos recibidos', 'handshake', 3::smallint,
  array['Préstamos familia', 'Préstamo bancario'],
  array['fuera']);

-- ===== FLUJO MAYOR · EGRESOS =====
select pg_temp.concepto('mayor', 'egreso', 'Gerencia', 'briefcase', 1::smallint,
  array['Gloria H.', 'Vladimir', 'Ivinovith', 'Mamina'],
  array['planilla_gerencia']);
select pg_temp.concepto('mayor', 'egreso', 'Administración', 'user-cog', 2::smallint,
  array['Mijail R.', 'Carlos R.'],
  array['planilla_gerencia']);
select pg_temp.concepto('mayor', 'egreso', 'Comisiones de cobro', 'credit-card', 3::smallint,
  array['Culqi', 'Yape', 'Expedia', 'Descuentos'],
  array['descuentos_cobro']);
select pg_temp.concepto('mayor', 'egreso', 'Financiero', 'landmark', 4::smallint,
  array['Cuotas de préstamo bancario', 'Comisiones bancarias', 'Intereses'],
  array['gastos_financieros']);
select pg_temp.concepto('mayor', 'egreso', 'Impuestos y tributos', 'receipt', 5::smallint,
  array['SUNAT', 'Tributos municipales'],
  array['impuesto']);
select pg_temp.concepto('mayor', 'egreso', 'Pago de préstamos', 'hand-coins', 6::smallint,
  array['Préstamos familia'],
  array['pago_prestamos']);
select pg_temp.concepto('mayor', 'egreso', 'Gestión', 'settings', 7::smallint,
  array['Gestión'],
  array['gastos_gestion']);
select pg_temp.concepto('mayor', 'egreso', 'Otros egresos', 'circle-ellipsis', 8::smallint,
  array['Otros'],
  array['otros_gastos']);

-- ===== FLUJO MENOR · INGRESOS =====
select pg_temp.concepto('menor', 'ingreso', 'Otros ingresos de caja', 'sparkles', 1::smallint,
  array['Devoluciones', 'Ingresos varios'],
  array['fuera', 'otros_ingresos']);

-- ===== FLUJO MENOR · EGRESOS =====
select pg_temp.concepto('menor', 'egreso', 'Proveedores', 'truck', 1::smallint,
  array['Carnes', 'Bebidas', 'Repostería', 'Cocina', 'Verduras', 'Salón', 'Limpieza', 'Utensilios de cocina', 'Uniformes', 'Cafetín Bosco', 'Cafetín Romero', 'Otros'],
  array['proveedores']);
select pg_temp.concepto('menor', 'egreso', 'Planilla', 'users', 2::smallint,
  array['Administrativa', 'Producción', 'Ventas', 'Apoyo', 'Gratificaciones', 'Seguros', 'Comisión de meta', 'Cafetín Romero', 'Cafetín Bosco'],
  array['planilla_administrativa', 'planilla_produccion', 'planilla_ventas', 'planilla_apoyo',
        'beneficios_laborales', 'beneficios_laborales', 'comision_meta', 'planilla_apoyo', 'planilla_apoyo']);
select pg_temp.concepto('menor', 'egreso', 'Gastos de gestión', 'plug', 3::smallint,
  array['Luz', 'Agua', 'Móviles', 'Internet', 'Cable', 'Cámara de Comercio', 'Camaleón', 'APDAYC', 'Otros'],
  array['gastos_gestion']);
select pg_temp.concepto('menor', 'egreso', 'Delivery', 'bike', 4::smallint,
  array['Combustible', 'Personal', 'Mantenimiento', 'Otros'],
  array['delivery']);
select pg_temp.concepto('menor', 'egreso', 'Movilidad', 'car', 5::smallint,
  array['Taxis', 'Combustible', 'Mantenimiento', 'Cafetín Bosco', 'Cafetín Romero', 'Otros'],
  array['movilidad']);
select pg_temp.concepto('menor', 'egreso', 'Marketing', 'megaphone', 6::smallint,
  array['Publicidad', 'Promoción', 'Músicos', 'Decoración', 'Equipos', 'Materiales', 'Otros'],
  array['marketing']);
select pg_temp.concepto('menor', 'egreso', 'Gastos administrativos', 'paperclip', 7::smallint,
  array['Artículos de oficina', 'Otros'],
  array['gastos_administrativos']);
select pg_temp.concepto('menor', 'egreso', 'Mantenimiento', 'wrench', 8::smallint,
  array['Local', 'Equipos', 'Otros'],
  array['gastos_gestion']);
select pg_temp.concepto('menor', 'egreso', 'Inversión', 'trending-up', 9::smallint,
  array['Maquinarias', 'Personal', 'Materiales', 'Documentación', 'Otros'],
  array['inversion']);
select pg_temp.concepto('menor', 'egreso', 'Obras', 'hammer', 10::smallint,
  array['Personal', 'Materiales', 'Mantenimiento', 'Otros'],
  array['obras']);
select pg_temp.concepto('menor', 'egreso', 'Consumo', 'utensils', 11::smallint,
  array['Instituciones', 'Personas', 'Familia'],
  array['consumo']);
select pg_temp.concepto('menor', 'egreso', 'Profesionalización', 'graduation-cap', 12::smallint,
  array['Asesorías', 'Capacitaciones', 'Cursos'],
  array['profesionalizacion']);
select pg_temp.concepto('menor', 'egreso', 'SUNAT y tributos', 'receipt', 13::smallint,
  array['Pago de impuesto', 'Factura', 'Detracción', 'Renta 4ta', 'Renta 5ta', 'AFP', 'ONP', 'EsSalud', 'SIS', 'CTS', 'SUNAFIL', 'Trámites', 'Servicio contable', 'Arrendamiento'],
  array['impuesto']);
select pg_temp.concepto('menor', 'egreso', 'Cafetín y comedor', 'coffee', 14::smallint,
  array['Bosco', 'Romero', 'Otros'],
  array['proveedores']);
select pg_temp.concepto('menor', 'egreso', 'Donación', 'heart-handshake', 15::smallint,
  array['Donación'],
  array['otros_gastos']);
select pg_temp.concepto('menor', 'egreso', 'Otros gastos', 'circle-ellipsis', 16::smallint,
  array['Otros'],
  array['otros_gastos']);

-- ---------------------------------------------------------------------
-- Parámetros (hoja SUPUESTOS del P&G)
-- ---------------------------------------------------------------------
insert into public.fin_parametros (clave, nombre, valor, unidad, grupo, orden) values
  ('comision_culqi',             'Comisión Culqi por venta con tarjeta', 0.036, '%',  'cobros', 1),
  ('meta_margen_bruto',          'Margen bruto mínimo',                  0.40,  '%',  'metas',  1),
  ('meta_margen_operativo',      'Margen operativo mínimo',              0.15,  '%',  'metas',  2),
  ('meta_margen_neto',           'Margen neto mínimo',                   0.10,  '%',  'metas',  3),
  ('meta_proveedores',           'Costo de proveedores máximo',          0.35,  '%',  'metas',  4),
  ('meta_costo_laboral',         'Costo laboral máximo',                 0.30,  '%',  'metas',  5),
  ('meta_prime_cost',            'Prime cost máximo',                    0.65,  '%',  'metas',  6),
  ('meta_marketing',             'Marketing máximo',                     0.03,  '%',  'metas',  7),
  ('esc_crecimiento_conservador','Crecimiento · escenario conservador', -0.05,  'pp', 'escenarios', 1),
  ('esc_crecimiento_optimista',  'Crecimiento · escenario optimista',    0.05,  'pp', 'escenarios', 2),
  ('esc_margen_conservador',     'Margen neto · escenario conservador', -0.02,  'pp', 'escenarios', 3),
  ('esc_margen_optimista',       'Margen neto · escenario optimista',    0.02,  'pp', 'escenarios', 4)
on conflict (clave) do update set nombre = excluded.nombre, unidad = excluded.unidad, grupo = excluded.grupo, orden = excluded.orden;

-- ---------------------------------------------------------------------
-- Verificación
-- ---------------------------------------------------------------------
select 'negocios' as catalogo, count(*) as total from public.org_negocios
union all select 'cuentas', count(*) from public.fin_cuentas
union all select 'conceptos flujo mayor', count(*) from public.fin_categorias where flujo = 'mayor'
union all select 'conceptos flujo menor', count(*) from public.fin_categorias where flujo = 'menor'
union all select 'detalles', count(*) from public.fin_subcategorias
union all select 'parámetros', count(*) from public.fin_parametros
union all select 'caja Conchopata con responsable', count(*) from public.fin_cuentas where nombre = 'Caja Conchopata' and responsable_id is not null;
