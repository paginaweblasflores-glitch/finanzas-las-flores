-- =====================================================================
-- 25 · Flujo menor por empresa: cada caja con su propia lista de conceptos
-- ---------------------------------------------------------------------
-- • Los conceptos del flujo menor pasan a ser de una empresa: los de Flor
--   quedan en Las Flores; Hotel Umaru recibe su lista (hoja SOPORTE de su Excel).
-- • El cargo de Flor pasa a «Jefe Contable Las Flores».
-- No cambia movimientos ni saldos. Se puede repetir.
-- =====================================================================
begin;

alter table public.fin_categorias add column if not exists negocio_id integer references public.org_negocios (id);
alter table public.fin_categorias drop constraint if exists fin_categorias_flujo_tipo_nombre_key;
create unique index if not exists fin_categorias_unica on public.fin_categorias (flujo, tipo, nombre, coalesce(negocio_id, 0));

-- Lo que ya existe en el flujo menor es la lista de Flor (Las Flores)
update public.fin_categorias set negocio_id = (select id from public.org_negocios where codigo = 'las-flores')
where flujo = 'menor' and negocio_id is null;

-- Lista de Hotel Umaru, en el orden de su Excel
insert into public.fin_categorias (flujo, tipo, nombre, orden, negocio_id, activo)
select 'menor', v.tipo, v.nombre, v.orden, n.id, v.nombre <> 'SIN CONCEPTO'
from (values
  ('ingreso', 'INGRESA.FLUJO.MAYOR', 1),
  ('egreso', 'PROVEEDORES', 2),
  ('egreso', 'PLANILLA', 3),
  ('egreso', 'GASTOS.DE.GESTION', 4),
  ('egreso', 'MARKETING', 5),
  ('egreso', 'GASTOS.ADMINISTRATIVOS', 6),
  ('egreso', 'DELIVERY', 7),
  ('egreso', 'MOVILIDAD', 8),
  ('egreso', 'INVERSION', 9),
  ('egreso', 'OBRAS', 10),
  ('egreso', 'SUNAT', 11),
  ('egreso', 'PROFESIONALIZACION', 12),
  ('egreso', 'MAQUINARIAS.O.EQUIPOS', 13),
  ('egreso', 'CONSUMO', 14),
  ('egreso', 'HOTEL', 15),
  ('egreso', 'OTROS GASTOS', 16),
  ('egreso', 'SIN CONCEPTO', 17)
) as v (tipo, nombre, orden)
cross join (select id from public.org_negocios where codigo = 'umaru') n
where not exists (select 1 from public.fin_categorias k where k.flujo = 'menor' and k.nombre = v.nombre and k.tipo = v.tipo and k.negocio_id = n.id);

insert into public.fin_subcategorias (categoria_id, nombre, linea_pyg, orden, activo)
select k.id, v.detalle, v.linea, v.orden, v.activo
from (values
  ('INGRESA.FLUJO.MAYOR', 'GERENCIA', 'fuera', 1, true),
  ('INGRESA.FLUJO.MAYOR', 'OFICINA', 'fuera', 2, true),
  ('INGRESA.FLUJO.MAYOR', '(sin detalle)', 'fuera', 99, false),
  ('PROVEEDORES', 'CARNES', 'proveedores', 1, true),
  ('PROVEEDORES', 'BEBIDAS', 'proveedores', 2, true),
  ('PROVEEDORES', 'COCINA', 'proveedores', 3, true),
  ('PROVEEDORES', 'VERDURAS', 'proveedores', 4, true),
  ('PROVEEDORES', 'LIMPIEZA', 'proveedores', 5, true),
  ('PROVEEDORES', 'SALÓN', 'proveedores', 6, true),
  ('PROVEEDORES', 'OTROS', 'proveedores', 7, true),
  ('PROVEEDORES', '(sin detalle)', 'proveedores', 99, false),
  ('PLANILLA', 'ADMINISTRATIVO', 'planilla_administrativa', 1, true),
  ('PLANILLA', 'PRODUCCION', 'planilla_produccion', 2, true),
  ('PLANILLA', 'VENTAS', 'planilla_ventas', 3, true),
  ('PLANILLA', 'APOYO', 'planilla_apoyo', 4, true),
  ('PLANILLA', 'HOTEL', 'planilla_administrativa', 5, true),
  ('PLANILLA', 'ADELANTOS', 'planilla_administrativa', 6, true),
  ('PLANILLA', '(sin detalle)', 'planilla_administrativa', 99, false),
  ('GASTOS.DE.GESTION', 'LUZ', 'gastos_gestion', 1, true),
  ('GASTOS.DE.GESTION', 'AGUA', 'gastos_gestion', 2, true),
  ('GASTOS.DE.GESTION', 'MOVILES', 'gastos_gestion', 3, true),
  ('GASTOS.DE.GESTION', 'CAMARA DE COMERCIO', 'gastos_gestion', 4, true),
  ('GASTOS.DE.GESTION', 'INTERNET', 'gastos_gestion', 5, true),
  ('GASTOS.DE.GESTION', 'CAMALEON', 'gastos_gestion', 6, true),
  ('GASTOS.DE.GESTION', 'CABLE', 'gastos_gestion', 7, true),
  ('GASTOS.DE.GESTION', 'APDAYC', 'gastos_gestion', 8, true),
  ('GASTOS.DE.GESTION', 'OTROS', 'gastos_gestion', 9, true),
  ('GASTOS.DE.GESTION', '(sin detalle)', 'gastos_gestion', 99, false),
  ('MARKETING', 'PUBLICIDAD', 'marketing', 1, true),
  ('MARKETING', 'PUBLICACIONES REDES', 'marketing', 2, true),
  ('MARKETING', 'MATERIALES', 'marketing', 3, true),
  ('MARKETING', 'MUSICOS', 'marketing', 4, true),
  ('MARKETING', 'DECORACION', 'marketing', 5, true),
  ('MARKETING', 'PROMOCION', 'marketing', 6, true),
  ('MARKETING', 'OTROS', 'marketing', 7, true),
  ('MARKETING', '(sin detalle)', 'marketing', 99, false),
  ('GASTOS.ADMINISTRATIVOS', 'ARTICULOS DE OFICINA', 'gastos_administrativos', 1, true),
  ('GASTOS.ADMINISTRATIVOS', 'OTROS', 'gastos_administrativos', 2, true),
  ('GASTOS.ADMINISTRATIVOS', '(sin detalle)', 'gastos_administrativos', 99, false),
  ('DELIVERY', 'COMBUSTIBLE', 'delivery', 1, true),
  ('DELIVERY', 'PERSONAL', 'delivery', 2, true),
  ('DELIVERY', 'MANTENIMIENTO', 'delivery', 3, true),
  ('DELIVERY', 'OTROS', 'delivery', 4, true),
  ('DELIVERY', '(sin detalle)', 'delivery', 99, false),
  ('MOVILIDAD', 'COMBUSTIBLE', 'movilidad', 1, true),
  ('MOVILIDAD', 'MANTENIMIENTO', 'movilidad', 2, true),
  ('MOVILIDAD', 'TAXIS', 'movilidad', 3, true),
  ('MOVILIDAD', 'OTROS', 'movilidad', 4, true),
  ('MOVILIDAD', 'RUTA', 'movilidad', 5, true),
  ('MOVILIDAD', '(sin detalle)', 'movilidad', 99, false),
  ('INVERSION', '(sin detalle)', 'inversion', 99, true),
  ('OBRAS', 'HOTEL UMARU', 'obras', 1, true),
  ('OBRAS', 'RESTAURANTE', 'obras', 2, true),
  ('OBRAS', 'SANTA ELENA', 'obras', 3, true),
  ('OBRAS', '(sin detalle)', 'obras', 99, false),
  ('SUNAT', 'PAGO DE IMPUESTO', 'impuesto', 1, true),
  ('SUNAT', 'AFP', 'impuesto', 2, true),
  ('SUNAT', 'FACTURA', 'impuesto', 3, true),
  ('SUNAT', 'TRÁMITES', 'impuesto', 4, true),
  ('SUNAT', 'SERVICIO CONTABLE', 'impuesto', 5, true),
  ('SUNAT', 'OTROS', 'impuesto', 6, true),
  ('SUNAT', '(sin detalle)', 'impuesto', 99, false),
  ('PROFESIONALIZACION', 'ASESORIAS', 'profesionalizacion', 1, true),
  ('PROFESIONALIZACION', 'CAPACITACIONES', 'profesionalizacion', 2, true),
  ('PROFESIONALIZACION', 'CURSOS', 'profesionalizacion', 3, true),
  ('PROFESIONALIZACION', '(sin detalle)', 'profesionalizacion', 99, false),
  ('MAQUINARIAS.O.EQUIPOS', '(sin detalle)', 'inversion', 99, true),
  ('CONSUMO', 'INSTITUCIONES', 'consumo', 1, true),
  ('CONSUMO', 'PERSONAS', 'consumo', 2, true),
  ('CONSUMO', 'FAMILIA', 'consumo', 3, true),
  ('CONSUMO', '(sin detalle)', 'consumo', 99, false),
  ('HOTEL', 'DESAYUNO', 'proveedores', 1, true),
  ('HOTEL', 'OTROS', 'proveedores', 2, true),
  ('HOTEL', '(sin detalle)', 'proveedores', 99, false),
  ('OTROS GASTOS', 'SERVICIOS', 'otros_gastos', 1, true),
  ('OTROS GASTOS', 'OTROS GASTOS', 'otros_gastos', 2, true),
  ('OTROS GASTOS', '(sin detalle)', 'otros_gastos', 99, false),
  ('SIN CONCEPTO', '(sin detalle)', 'otros_gastos', 99, true)
) as v (concepto, detalle, linea, orden, activo)
join public.fin_categorias k on k.flujo = 'menor' and k.nombre = v.concepto
 and k.negocio_id = (select id from public.org_negocios where codigo = 'umaru')
where not exists (select 1 from public.fin_subcategorias s where s.categoria_id = k.id and s.nombre = v.detalle);

-- Cargo de Flor
update public.org_perfiles set cargo = 'Jefe Contable Las Flores' where usuario = 'flor';

commit;

-- Verificación: conceptos del flujo menor por empresa
select n.nombre as empresa, count(*) as conceptos
from public.fin_categorias k join public.org_negocios n on n.id = k.negocio_id
where k.flujo = 'menor' group by n.nombre;
