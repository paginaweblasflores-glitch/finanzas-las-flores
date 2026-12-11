-- =====================================================================
-- 08_nombres_negocios.sql · Una sola forma de nombrar negocios y cajas
--
-- · En pantallas: solo el nombre comercial (Restaurante Las Flores, Hotel Umaru, Restobar Mamina).
-- · En documentos formales: RUC - RAZÓN SOCIAL (nombre comercial), igual que el sistema de logística.
-- · Conchopata y Santa Elena son referencias de zona: quedan solo en la descripción del negocio.
-- · Restobar Mamina aún no tiene RUC propio (en trámite): queda sin RUC hasta tenerlo.
-- · En Gerencia, «Mamina» es la señora fundadora, no el negocio.
--
-- Ejecutar después de 07. Se puede volver a ejecutar.
-- IMPORTANTE: no volver a ejecutar 03_catalogos.sql después de este archivo
-- (volvería a crear «Caja Conchopata», «Caja Santa Elena» y el detalle «Mamina»).
-- =====================================================================

-- ---------------------------------------------------------------------
-- RUC y razón social de cada negocio (datos de SUNAT)
-- ---------------------------------------------------------------------
alter table public.org_negocios add column if not exists ruc text;
alter table public.org_negocios add column if not exists razon_social text;

update public.org_negocios set
  ruc = '20494980801', razon_social = 'CORPORACIÓN LAS FLORES S.A.C.', descripcion = 'Restaurante · Conchopata'
where codigo = 'las-flores';

update public.org_negocios set
  ruc = '20609784254', razon_social = 'CLUB LAS FLORES S.A.C.', descripcion = 'Hotel y restaurante · Santa Elena'
where codigo = 'umaru';

update public.org_negocios set
  ruc = null, razon_social = null, descripcion = 'Restobar · en implementación'
where codigo = 'mamina';

-- ---------------------------------------------------------------------
-- Cajas menores: con el nombre del negocio al que pertenecen
-- ---------------------------------------------------------------------
update public.fin_cuentas set nombre = 'Caja Las Flores'
where nombre = 'Caja Conchopata'
  and not exists (select 1 from public.fin_cuentas where nombre = 'Caja Las Flores');

update public.fin_cuentas set nombre = 'Caja Hotel Umaru'
where nombre = 'Caja Santa Elena'
  and not exists (select 1 from public.fin_cuentas where nombre = 'Caja Hotel Umaru');

-- ---------------------------------------------------------------------
-- Gerencia: la señora Mamina (persona), distinta del Restobar Mamina (negocio)
-- ---------------------------------------------------------------------
update public.fin_subcategorias s set nombre = 'Sra. Mamina (fundadora)'
from public.fin_categorias c
where s.categoria_id = c.id
  and c.flujo = 'mayor' and c.tipo = 'egreso' and c.nombre = 'Gerencia'
  and s.nombre = 'Mamina'
  and not exists (select 1 from public.fin_subcategorias x where x.categoria_id = c.id and x.nombre = 'Sra. Mamina (fundadora)');

-- ---------------------------------------------------------------------
-- Verificación
-- ---------------------------------------------------------------------
select 'negocio' as que, nombre, coalesce(ruc || ' - ' || razon_social, 'sin RUC propio') as detalle, descripcion as extra
from public.org_negocios
union all
select 'caja menor', nombre, null, null from public.fin_cuentas where tipo = 'caja_menor'
union all
select 'gerencia', s.nombre, null, null
from public.fin_subcategorias s join public.fin_categorias c on c.id = s.categoria_id
where c.flujo = 'mayor' and c.tipo = 'egreso' and c.nombre = 'Gerencia'
order by 1, 2;
