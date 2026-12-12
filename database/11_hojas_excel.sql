-- =====================================================================
-- 11_hojas_excel.sql · Los registros, idénticos a los Excel
--
-- 1. Cargos: Gerente Financiera (Ivi) y Jefa de Contabilidad (Flor).
-- 2. Conceptos y detalles con los mismos nombres y orden de los Excel.
--    Lo ya registrado se conserva: los conceptos se renombran, no se borran.
-- 3. «Culqi por depositar»: lo vendido con tarjeta que el banco aún no abona
--    (columnas CULQI y REAL del Excel del flujo mayor).
-- 4. Clave de corrección por usuario. Nadie corrige ni anula sin ella.
--    Empieza en 1980 (prueba) y cada uno la cambia en «Mi perfil».
-- 5. Registrar, corregir y anular pasan solo por funciones que validan todo.
-- 6. fin_cubo: datos para las tablas dinámicas.
--
-- Ejecutar después de 10. Se puede volver a ejecutar.
-- IMPORTANTE: después de este archivo no volver a ejecutar 03 ni 05.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Cargos y orden en la lista de ingreso
-- ---------------------------------------------------------------------
update public.org_perfiles set cargo = 'Gerente Financiera',   orden = 1 where usuario = 'ivi';
update public.org_perfiles set cargo = 'Gerente General',      orden = 2 where usuario = 'mijail';
update public.org_perfiles set cargo = 'Jefa de Contabilidad', orden = 3 where usuario = 'flor';

-- ---------------------------------------------------------------------
-- 2. Conceptos y detalles como en las hojas DEFINICIONES
--    «(sin detalle)»: conceptos que en el Excel no tienen lista de detalle.
-- ---------------------------------------------------------------------
create or replace function pg_temp.concepto_excel(
  p_flujo text, p_tipo text, p_nombre text, p_antiguo text, p_orden int,
  p_detalles text[],              -- «nombre en el Excel» o «nombre en el Excel<-nombre anterior»
  p_lineas text[],                -- línea del P&G de cada detalle (la última se repite)
  p_quitar text[] default '{}'    -- detalles anteriores que el Excel no tiene
)
returns void
language plpgsql
as $$
declare
  v_cat integer;
  v_nuevo text;
  v_viejo text;
  v_sub integer;
  i integer;
begin
  select id into v_cat from public.fin_categorias where flujo = p_flujo and tipo = p_tipo and nombre = p_nombre;
  if v_cat is null and p_antiguo is not null then
    update public.fin_categorias set nombre = p_nombre
    where flujo = p_flujo and tipo = p_tipo and nombre = p_antiguo
    returning id into v_cat;
  end if;
  if v_cat is null then
    insert into public.fin_categorias (flujo, tipo, nombre, orden) values (p_flujo, p_tipo, p_nombre, p_orden)
    returning id into v_cat;
  end if;
  update public.fin_categorias set orden = p_orden, activo = true where id = v_cat;

  for i in 1 .. array_length(p_detalles, 1) loop
    v_nuevo := split_part(p_detalles[i], '<-', 1);
    v_viejo := nullif(split_part(p_detalles[i], '<-', 2), '');
    select id into v_sub from public.fin_subcategorias where categoria_id = v_cat and nombre = v_nuevo;
    if v_sub is null and v_viejo is not null then
      update public.fin_subcategorias set nombre = v_nuevo where categoria_id = v_cat and nombre = v_viejo returning id into v_sub;
    end if;
    if v_sub is null then
      insert into public.fin_subcategorias (categoria_id, nombre, linea_pyg, orden)
      values (v_cat, v_nuevo, p_lineas[least(i, array_length(p_lineas, 1))], i) returning id into v_sub;
    end if;
    update public.fin_subcategorias set orden = i, activo = true where id = v_sub;
  end loop;

  update public.fin_subcategorias set activo = false where categoria_id = v_cat and nombre = any (p_quitar);
end;
$$;

-- ===== FLUJO MENOR (Excel de Flor), en el orden de su lista CONCEPTOS =====
select pg_temp.concepto_excel('menor', 'ingreso', 'INGRESA.FLUJO.MAYOR', null, 1, array['GERENCIA', 'CAJA'], array['fuera']);
select pg_temp.concepto_excel('menor', 'egreso', 'PROVEEDORES', 'Proveedores', 2,
  array['CARNES<-Carnes', 'BEBIDAS<-Bebidas', 'REPOSTERIA<-Repostería', 'COCINA<-Cocina', 'VERDURAS<-Verduras', 'SALON<-Salón', 'LIMPIEZA<-Limpieza',
        'UTENSILIOS COCINA<-Utensilios de cocina', 'UNIFORMES<-Uniformes', 'OTROS<-Otros', 'CAFETÍN BOSCO<-Cafetín Bosco', 'CAFETÍN ROMERO<-Cafetín Romero'],
  array['proveedores']);
select pg_temp.concepto_excel('menor', 'egreso', 'PLANILLA', 'Planilla', 3,
  array['ADMINISTRATIVA<-Administrativa', 'PRODUCCION<-Producción', 'VENTAS<-Ventas', 'APOYO<-Apoyo', 'GRATIFICACIONES<-Gratificaciones', 'SEGUROS<-Seguros',
        'CAFETIN ROMERO<-Cafetín Romero', 'CAFETIN BOSCO<-Cafetín Bosco'],
  array['planilla_administrativa', 'planilla_produccion', 'planilla_ventas', 'planilla_apoyo', 'beneficios_laborales', 'beneficios_laborales', 'planilla_apoyo', 'planilla_apoyo'],
  array['Comisión de meta']);
select pg_temp.concepto_excel('menor', 'egreso', 'GASTOS.DE.GESTION', 'Gastos de gestión', 4,
  array['LUZ<-Luz', 'AGUA<-Agua', 'MÓVILES<-Móviles', 'CÁMARA DE COMERCIO<-Cámara de Comercio', 'INTERNET<-Internet', 'CAMALEON<-Camaleón', 'CABLE<-Cable', 'APDAYC', 'OTROS<-Otros'],
  array['gastos_gestion']);
select pg_temp.concepto_excel('menor', 'egreso', 'MARKETING', 'Marketing', 5,
  array['PUBLICIDAD<-Publicidad', 'EQUIPOS<-Equipos', 'MATERIALES<-Materiales', 'MÚSICOS<-Músicos', 'DECORACIÓN<-Decoración', 'PROMOCIÓN<-Promoción', 'OTROS<-Otros'],
  array['marketing']);
select pg_temp.concepto_excel('menor', 'egreso', 'GASTOS.ADMINISTRATIVOS', 'Gastos administrativos', 6,
  array['ARTÍCULOS DE OFICINA<-Artículos de oficina', 'OTROS<-Otros'], array['gastos_administrativos']);
select pg_temp.concepto_excel('menor', 'egreso', 'DELIVERY', 'Delivery', 7,
  array['COMBUSTIBLE<-Combustible', 'PERSONAL<-Personal', 'MANTENIMIENTO<-Mantenimiento', 'OTROS<-Otros'], array['delivery']);
select pg_temp.concepto_excel('menor', 'egreso', 'MOVILIDAD', 'Movilidad', 8,
  array['COMBUSTIBLE<-Combustible', 'MANTENIMIENTO<-Mantenimiento', 'TAXIS<-Taxis', 'OTROS<-Otros', 'CAFETÍN BOSCO<-Cafetín Bosco', 'CAFETÍN ROMERO<-Cafetín Romero'],
  array['movilidad']);
select pg_temp.concepto_excel('menor', 'egreso', 'INVERSION', 'Inversión', 9,
  array['PERSONAL<-Personal', 'MAQUINARIAS<-Maquinarias', 'DOCUMENTACIÓN<-Documentación', 'MATERIALES<-Materiales', 'OTROS<-Otros'], array['inversion']);
select pg_temp.concepto_excel('menor', 'egreso', 'MANTENIMIENTO', 'Mantenimiento', 10, array['(sin detalle)<-Otros'], array['gastos_gestion'], array['Local', 'Equipos']);
select pg_temp.concepto_excel('menor', 'egreso', 'OBRAS', 'Obras', 11,
  array['PERSONAL<-Personal', 'MATERIALES<-Materiales', 'MANTENIMIENTO<-Mantenimiento', 'OTROS<-Otros'], array['obras']);
select pg_temp.concepto_excel('menor', 'egreso', 'OTROS GASTOS', 'Otros gastos', 12, array['(sin detalle)<-Otros'], array['otros_gastos']);
select pg_temp.concepto_excel('menor', 'egreso', 'CONSUMO', 'Consumo', 13,
  array['INSTITUCIONES<-Instituciones', 'PERSONAS<-Personas', 'FAMILIA<-Familia'], array['consumo']);
select pg_temp.concepto_excel('menor', 'egreso', 'DONACION', 'Donación', 14, array['(sin detalle)<-Donación'], array['otros_gastos']);
select pg_temp.concepto_excel('menor', 'egreso', 'SUNAT', 'SUNAT y tributos', 15,
  array['PAGO DE IMPUESTO<-Pago de impuesto', 'AFP', 'FACTURA<-Factura', 'TRÁMITES<-Trámites', 'SERVICIO CONTABLE<-Servicio contable', 'SIS', 'SUNAFIL',
        'DETRACCIÓN<-Detracción', 'ARRENDAMIENTO<-Arrendamiento', 'ONP', 'CTS', 'ESSALUD<-EsSalud', 'RENTA 4TA<-Renta 4ta', 'RENTA 5TA<-Renta 5ta'],
  array['impuesto']);
select pg_temp.concepto_excel('menor', 'egreso', 'CAFETIN-COMEDOR', 'Cafetín y comedor', 16, array['BOSCO<-Bosco', 'ROMERO<-Romero', 'OTROS<-Otros'], array['proveedores']);
select pg_temp.concepto_excel('menor', 'egreso', 'PROFESIONALIZACION', 'Profesionalización', 17,
  array['ASESORIAS<-Asesorías', 'CAPACITACIONES<-Capacitaciones', 'CURSOS<-Cursos'], array['profesionalizacion']);
select pg_temp.concepto_excel('menor', 'egreso', 'CAFETÍN BOSCO', null, 18, array['(sin detalle)'], array['proveedores']);
select pg_temp.concepto_excel('menor', 'egreso', 'CAFETÍN ROMERO', null, 19, array['(sin detalle)'], array['proveedores']);

-- ===== FLUJO MAYOR (Excel de la Sra. Ivi), en el orden de su lista CONCEPTO =====
-- Un concepto puede existir como ingreso y como egreso: el signo del importe decide.
select pg_temp.concepto_excel('mayor', 'egreso',  'Administracion', 'Administración', 1, array['Mijail R.', 'Carlos R.'], array['planilla_gerencia']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'BBVA', null, 2, array['(sin detalle)'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'BBVA', null, 2, array['(sin detalle)'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Culqi', null, 3, array['Transferencias', 'Prestamos', 'Ajuste'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Culqi', null, 3, array['Transferencias', 'Prestamos', 'Ajuste'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Descuentos', null, 4, array['(sin detalle)'], array['descuentos_cobro']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Detraccion', null, 5, array['(sin detalle)'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Detraccion', null, 5, array['(sin detalle)'], array['impuesto']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Expedia', null, 6, array['(sin detalle)'], array['ventas']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Expedia', null, 6, array['(sin detalle)'], array['descuentos_cobro']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Financiero', null, 7, array['(sin detalle)<-Cuotas de préstamo bancario'], array['gastos_financieros'],
  array['Comisiones bancarias', 'Intereses']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Flujo.menor', null, 8, array['Conchopata', 'Santa Elena'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Gerencia', null, 9, array['Gloria H.', 'Vladimir', 'Ivinovith', 'Mamina<-Sra. Mamina (fundadora)'], array['planilla_gerencia']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Gestion', 'Gestión', 10, array['(sin detalle)<-Gestión'], array['gastos_gestion']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Impuestos y tributos', null, 11, array['(sin detalle)<-SUNAT'], array['impuesto'], array['Tributos municipales']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Ingresos extra', null, 12, array['(sin detalle)<-Ingresos extra'], array['otros_ingresos'], array['Ajuste de caja']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Maria Romero', null, 13, array['(sin detalle)'], array['ventas']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Maria Romero', null, 13, array['(sin detalle)'], array['proveedores']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Prestamos familia', 'Préstamos recibidos', 14, array['(sin detalle)<-Préstamos familia'], array['fuera'], array['Préstamo bancario']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Prestamos familia', 'Pago de préstamos', 14, array['(sin detalle)<-Préstamos familia'], array['pago_prestamos']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'SJB CAFETÍN', null, 15, array['(sin detalle)'], array['ventas']);
select pg_temp.concepto_excel('mayor', 'egreso',  'SJB CAFETÍN', null, 15, array['(sin detalle)'], array['proveedores']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'SJB COMEDOR', null, 16, array['(sin detalle)'], array['ventas']);
select pg_temp.concepto_excel('mayor', 'egreso',  'SJB COMEDOR', null, 16, array['(sin detalle)'], array['proveedores']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Transferencias', null, 17, array['BBVA', 'BBVA MAMINA', 'BCP1', 'BCP2', 'HOTEL UMARU', 'UMARU DOLARES'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Transferencias', null, 17, array['BBVA', 'BBVA MAMINA', 'BCP1', 'BCP2', 'HOTEL UMARU', 'UMARU DOLARES'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Traslado bancario', null, 18, array['BCP UMARU', 'BBVA', 'BCP1', 'BCP UMARU DOLARES'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'Traslado bancario', null, 18, array['BCP UMARU', 'BBVA', 'BCP1', 'BCP UMARU DOLARES'], array['fuera']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'Ventas', null, 19,
  array['BREAKS<-Breaks', 'Cafetín SJB', 'FERIAS<-Ferias', 'Hotel', 'Maria Romero<-María Romero', 'Oficina 1', 'Oficina 2', 'Restaurante', 'SJB Comedor', 'Restobar Mamina'],
  array['ventas']);
select pg_temp.concepto_excel('mayor', 'ingreso', 'YAPE', null, 20, array['Ingresos', 'Ajuste'], array['otros_ingresos', 'fuera']);
select pg_temp.concepto_excel('mayor', 'egreso',  'YAPE', null, 20, array['Ingresos', 'Egresos', 'Ajuste', 'Comisiones', 'Servicios', 'Tributos'],
  array['fuera', 'otros_gastos', 'fuera', 'gastos_financieros', 'gastos_gestion', 'impuesto']);

-- Conceptos que ya no se eligen a mano (lo registrado con ellos sigue contando).
-- «Comisiones de cobro» lo usa el sistema para la comisión de Culqi.
update public.fin_categorias set activo = false
where (flujo, tipo, nombre) in (('menor', 'ingreso', 'Otros ingresos de caja'), ('mayor', 'egreso', 'Comisiones de cobro'), ('mayor', 'egreso', 'Otros egresos'));

-- ---------------------------------------------------------------------
-- 3. Culqi por depositar: una cuenta de paso por cada banco con tarjeta
-- ---------------------------------------------------------------------
alter table public.fin_cuentas drop constraint if exists fin_cuentas_tipo_check;
alter table public.fin_cuentas add constraint fin_cuentas_tipo_check check (tipo in ('efectivo', 'banco', 'caja_menor', 'por_cobrar'));
alter table public.fin_cuentas add column if not exists banco_id smallint references public.fin_cuentas (id);

insert into public.fin_cuentas (nombre, tipo, flujo, moneda, negocio_id, banco_id, orden)
select v.nombre, 'por_cobrar', 'mayor', b.moneda, b.negocio_id, b.id, v.orden
from (values ('Culqi por depositar · Las Flores', 'BCP 01 · Las Flores', 12),
             ('Culqi por depositar · Hotel Umaru', 'BCP 03 · Hotel Umaru', 13),
             ('Culqi por depositar · Umaru dólares', 'BCP Dólares · Hotel Umaru', 14)) as v(nombre, banco, orden)
join public.fin_cuentas b on b.nombre = v.banco
on conflict (nombre) do update set tipo = excluded.tipo, banco_id = excluded.banco_id, negocio_id = excluded.negocio_id, orden = excluded.orden;

-- Código fijo de cada cuenta: la hoja lo usa para ubicar sus columnas aunque cambie el nombre
alter table public.fin_cuentas add column if not exists codigo text unique;
update public.fin_cuentas c set codigo = v.codigo
from (values ('Efectivo Consorcio', 'efectivo'), ('Efectivo Dólares', 'dolares'), ('BCP 01 · Las Flores', 'bcp01'), ('BBVA · Las Flores', 'bbva'),
             ('BCP 03 · Hotel Umaru', 'bcp03'), ('BCP Dólares · Hotel Umaru', 'bcp03-usd'), ('B. Nación · Detracciones', 'nacion'),
             ('BBVA · Maminita', 'maminita'), ('Caja Las Flores', 'caja-conchopata'), ('Caja Hotel Umaru', 'caja-santa-elena'),
             ('Culqi por depositar · Las Flores', 'culqi-bcp01'), ('Culqi por depositar · Hotel Umaru', 'culqi-bcp03'),
             ('Culqi por depositar · Umaru dólares', 'culqi-bcp03-usd')) as v(nombre, codigo)
where c.nombre = v.nombre and c.codigo is null;
-- En el Excel el bloque dice «B-NACION-CLUB»: es la cuenta de Club Las Flores (Hotel Umaru)
update public.fin_cuentas set negocio_id = (select id from public.org_negocios where codigo = 'umaru') where codigo = 'nacion';

-- Un traslado ahora también guarda su concepto (Culqi, YAPE, Transferencias, Flujo.menor…)
alter table public.fin_movimientos drop constraint if exists fin_mov_transferencia_ck;
alter table public.fin_movimientos add constraint fin_mov_transferencia_ck check (
  (tipo = 'transferencia' and cuenta_destino_id is not null and cuenta_destino_id <> cuenta_id)
  or (tipo <> 'transferencia' and subcategoria_id is not null and cuenta_destino_id is null)
);
create index if not exists fin_mov_origen_idx on public.fin_movimientos (origen_id) where origen_id is not null;

-- Concepto de los traslados que ya existían
alter table public.fin_movimientos disable trigger user;
with detalle as (
  select s.id, c.nombre as concepto, s.nombre as detalle
  from public.fin_subcategorias s join public.fin_categorias c on c.id = s.categoria_id
  where c.flujo = 'mayor' and c.tipo = 'egreso'
), clasificado as (
  select m.id,
    case when d.tipo = 'caja_menor' then 'Flujo.menor'
         when m.medio_pago = 'tarjeta' then 'Culqi'
         when m.medio_pago = 'yape' then 'YAPE'
         when o.nombre like 'B. Nación%' or d.nombre like 'B. Nación%' then 'Detraccion'
         else 'Transferencias' end as concepto,
    case when d.nombre = 'Caja Hotel Umaru' then 'Santa Elena'
         when d.tipo = 'caja_menor' then 'Conchopata'
         when m.medio_pago = 'tarjeta' then 'Transferencias'
         when m.medio_pago = 'yape' then 'Ingresos'
         when o.nombre like 'B. Nación%' or d.nombre like 'B. Nación%' then '(sin detalle)'
         else case (case when o.tipo = 'banco' then o.nombre else d.nombre end)
                when 'BCP 01 · Las Flores' then 'BCP1'
                when 'BBVA · Las Flores' then 'BBVA'
                when 'BBVA · Maminita' then 'BBVA MAMINA'
                when 'BCP 03 · Hotel Umaru' then 'HOTEL UMARU'
                else 'UMARU DOLARES' end
    end as detalle
  from public.fin_movimientos m
  join public.fin_cuentas o on o.id = m.cuenta_id
  join public.fin_cuentas d on d.id = m.cuenta_destino_id
  where m.tipo = 'transferencia' and m.subcategoria_id is null and m.flujo = 'mayor'
)
update public.fin_movimientos m set subcategoria_id = d.id
from clasificado k join detalle d on d.concepto = k.concepto and d.detalle = k.detalle
where m.id = k.id;
alter table public.fin_movimientos enable trigger user;

-- ---------------------------------------------------------------------
-- 4. Clave de corrección (hash bcrypt; nadie puede leerla)
-- ---------------------------------------------------------------------
create table if not exists public.seg_claves_correccion (
  perfil_id         uuid primary key references public.org_perfiles (id) on delete cascade,
  clave_hash        text not null,
  por_defecto       boolean not null default true,
  actualizada_en    timestamptz not null default now(),
  intentos          smallint not null default 0,
  bloqueada_hasta   timestamptz,
  desbloqueo_hasta  timestamptz     -- gerencia: configuración abierta hasta esta hora
);
alter table public.seg_claves_correccion enable row level security;
revoke all on public.seg_claves_correccion from public, anon, authenticated;

insert into public.seg_claves_correccion (perfil_id, clave_hash)
select id, extensions.crypt('1980', extensions.gen_salt('bf', 8)) from public.org_perfiles
on conflict (perfil_id) do nothing;

-- Devuelve null si la clave es correcta, o el mensaje de error. Al quinto intento fallido se bloquea 10 minutos.
create or replace function public.seg_revisar_clave(p_clave text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  k seg_claves_correccion%rowtype;
begin
  select * into k from seg_claves_correccion where perfil_id = auth.uid() for update;
  if not found then
    insert into seg_claves_correccion (perfil_id, clave_hash)
    select id, extensions.crypt('1980', extensions.gen_salt('bf', 8)) from org_perfiles where id = auth.uid()
    returning * into k;
    if k.perfil_id is null then return 'Su sesión venció. Vuelva a ingresar.'; end if;
  end if;
  if k.bloqueada_hasta > now() then
    return 'Demasiados intentos. Espere ' || ceil(extract(epoch from k.bloqueada_hasta - now()) / 60)::int || ' min.';
  end if;
  if coalesce(p_clave, '') = '' then
    return 'Escriba su clave de corrección.';
  end if;
  if extensions.crypt(p_clave, k.clave_hash) = k.clave_hash then
    update seg_claves_correccion set intentos = 0, bloqueada_hasta = null where perfil_id = k.perfil_id;
    return null;
  end if;
  if k.intentos >= 4 then
    update seg_claves_correccion set intentos = 0, bloqueada_hasta = now() + interval '10 minutes' where perfil_id = k.perfil_id;
    return 'Clave incorrecta. Por seguridad quedó bloqueada 10 minutos.';
  end if;
  update seg_claves_correccion set intentos = k.intentos + 1 where perfil_id = k.perfil_id;
  return 'Clave de corrección incorrecta. Intentos restantes: ' || (4 - k.intentos) || '.';
end;
$$;

create or replace function public.seg_cambiar_clave_correccion(p_actual text, p_nueva text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_error text;
begin
  if p_nueva is null or p_nueva !~ '^[0-9]{4,8}$' then
    return jsonb_build_object('error', 'La nueva clave debe tener de 4 a 8 números.');
  end if;
  v_error := seg_revisar_clave(p_actual);
  if v_error is not null then return jsonb_build_object('error', v_error, 'campo', 'actual'); end if;
  if p_nueva = p_actual then return jsonb_build_object('error', 'La nueva clave debe ser distinta de la actual.'); end if;
  update seg_claves_correccion
     set clave_hash = extensions.crypt(p_nueva, extensions.gen_salt('bf', 8)), por_defecto = false, actualizada_en = now()
   where perfil_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

-- Estado de la clave propia y de la configuración (sin mostrar nada secreto)
create or replace function public.seg_estado_clave()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('por_defecto', por_defecto, 'actualizada_en', actualizada_en,
                            'configuracion_hasta', case when desbloqueo_hasta > now() then desbloqueo_hasta end)
  from seg_claves_correccion where perfil_id = auth.uid()
$$;

-- Gerencia abre la configuración por 15 minutos con su clave
create or replace function public.seg_abrir_configuracion(p_clave text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_error text;
begin
  if not seg_es_gerente() then return jsonb_build_object('error', 'Solo gerencia puede cambiar la configuración.'); end if;
  v_error := seg_revisar_clave(p_clave);
  if v_error is not null then return jsonb_build_object('error', v_error); end if;
  update seg_claves_correccion set desbloqueo_hasta = now() + interval '15 minutes' where perfil_id = auth.uid();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.seg_configuracion_abierta()
returns boolean
language sql stable security definer set search_path = public
as $$
  select seg_es_gerente() and exists (select 1 from seg_claves_correccion where perfil_id = auth.uid() and desbloqueo_hasta > now())
$$;

-- Los catálogos solo se cambian con la configuración abierta
do $$
declare
  t text;
begin
  foreach t in array array['org_negocios', 'fin_lineas_pyg', 'fin_cuentas', 'fin_categorias', 'fin_subcategorias', 'fin_parametros', 'fin_cierres']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_gerencia', t);
    execute format('create policy %I on public.%I for all to authenticated using (seg_configuracion_abierta()) with check (seg_configuracion_abierta())', t || '_gerencia', t);
  end loop;
end;
$$;
drop policy if exists org_perfiles_gerencia on public.org_perfiles;
create policy org_perfiles_gerencia on public.org_perfiles
  for update to authenticated using (seg_configuracion_abierta()) with check (seg_configuracion_abierta());

-- ---------------------------------------------------------------------
-- 5. Registrar, corregir y anular: solo por estas funciones
-- ---------------------------------------------------------------------
drop policy if exists fin_mov_crear on public.fin_movimientos;
drop policy if exists fin_mov_editar on public.fin_movimientos;
revoke insert, update, delete on public.fin_movimientos from authenticated;

-- Guarda una fila de la hoja: el movimiento principal y los que dependen de él
-- (comisión de Culqi, abono del banco, comisión de una transferencia).
--   p_id null  → fila nueva (sin clave)
--   p_id       → corrección de una fila propia (exige la clave)
create or replace function public.fin_guardar_fila(p_id bigint, p_principal jsonb, p_hijos jsonb default '[]', p_clave text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_rol    text := seg_rol();
  v_flujo  text;
  v_error  text;
  v_antes  fin_movimientos%rowtype;
  v_id     bigint;
  v_estado text := 'confirmado';
  m        fin_movimientos%rowtype;
  h        fin_movimientos%rowtype;
  v_hijo   jsonb;
  v_dest   fin_cuentas%rowtype;
begin
  v_flujo := case v_rol when 'flujo_mayor' then 'mayor' when 'flujo_menor' then 'menor' end;
  if v_flujo is null then
    return jsonb_build_object('error', 'Gerencia solo consulta los registros.');
  end if;

  m := jsonb_populate_record(null::fin_movimientos, p_principal);

  -- Nada es opcional
  if m.fecha is null or m.importe is null or m.subcategoria_id is null
     or coalesce(trim(m.descripcion), '') = '' or coalesce(trim(m.comprobante), '') = ''
     or (v_flujo = 'menor' and coalesce(trim(m.responsable), '') = '') then
    return jsonb_build_object('error', 'Complete todos los datos de la fila: ninguno es opcional.');
  end if;
  if v_flujo = 'menor' and (m.tipo = 'transferencia' or m.cuenta_id not in (select seg_mis_cuentas())) then
    return jsonb_build_object('error', 'Esa caja no está a su cargo.');
  end if;

  if p_id is not null then
    select * into v_antes from fin_movimientos where id = p_id for update;
    if not found or v_antes.flujo <> v_flujo or v_antes.origen_id is not null or v_antes.creado_por is distinct from v_uid then
      return jsonb_build_object('error', 'Solo puede corregir las filas que usted registró.');
    end if;
    if v_antes.anulado then return jsonb_build_object('error', 'Esa fila está anulada.'); end if;
    v_error := seg_revisar_clave(p_clave);
    if v_error is not null then return jsonb_build_object('error', v_error, 'clave', true); end if;
  end if;

  -- Una entrega a una caja con responsable espera a que ella la confirme
  if m.tipo = 'transferencia' then
    select * into v_dest from fin_cuentas where id = m.cuenta_destino_id;
    if v_dest.tipo = 'caja_menor' and v_dest.responsable_id is not null then
      v_estado := 'pendiente';
      -- Al corregir otra cosa (no el monto ni la caja), conserva lo que ya respondió
      if p_id is not null and v_antes.cuenta_destino_id = m.cuenta_destino_id and v_antes.importe = round(m.importe, 2) then
        v_estado := v_antes.estado;
      end if;
    end if;
  end if;

  if p_id is null then
    insert into fin_movimientos (fecha, flujo, tipo, negocio_id, cuenta_id, cuenta_destino_id, subcategoria_id, medio_pago,
                                 descripcion, responsable, comprobante, importe, estado, creado_por)
    values (m.fecha, v_flujo, m.tipo, m.negocio_id, m.cuenta_id, m.cuenta_destino_id, m.subcategoria_id, m.medio_pago,
            trim(m.descripcion), nullif(trim(m.responsable), ''), trim(m.comprobante), round(m.importe, 2), v_estado, v_uid)
    returning id into v_id;
  else
    v_id := p_id;
    update fin_movimientos set
      fecha = m.fecha, tipo = m.tipo, negocio_id = m.negocio_id, cuenta_id = m.cuenta_id, cuenta_destino_id = m.cuenta_destino_id,
      subcategoria_id = m.subcategoria_id, medio_pago = m.medio_pago, descripcion = trim(m.descripcion),
      responsable = nullif(trim(m.responsable), ''), comprobante = trim(m.comprobante), importe = round(m.importe, 2), estado = v_estado
    where id = p_id;
    delete from fin_movimientos where origen_id = p_id;
  end if;

  for v_hijo in select * from jsonb_array_elements(coalesce(p_hijos, '[]')) loop
    h := jsonb_populate_record(null::fin_movimientos, v_hijo);
    insert into fin_movimientos (fecha, flujo, tipo, negocio_id, cuenta_id, cuenta_destino_id, subcategoria_id, medio_pago,
                                 descripcion, comprobante, importe, estado, origen_id, creado_por, es_prueba)
    values (m.fecha, v_flujo, h.tipo, m.negocio_id, h.cuenta_id, h.cuenta_destino_id, h.subcategoria_id, h.medio_pago,
            h.descripcion, trim(m.comprobante), round(h.importe, 2), 'confirmado', v_id, v_uid, coalesce(v_antes.es_prueba, false));
  end loop;

  return jsonb_build_object('id', v_id, 'estado', v_estado);
end;
$$;

create or replace function public.fin_anular_fila(p_id bigint, p_motivo text, p_clave text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_antes fin_movimientos%rowtype;
  v_flujo text := case seg_rol() when 'flujo_mayor' then 'mayor' when 'flujo_menor' then 'menor' end;
  v_error text;
begin
  if length(trim(coalesce(p_motivo, ''))) < 3 then
    return jsonb_build_object('error', 'Escriba el motivo de la anulación.');
  end if;
  select * into v_antes from fin_movimientos where id = p_id for update;
  if not found or v_antes.flujo is distinct from v_flujo or v_antes.origen_id is not null or v_antes.creado_por is distinct from auth.uid() then
    return jsonb_build_object('error', 'Solo puede anular las filas que usted registró.');
  end if;
  if v_antes.anulado then return jsonb_build_object('error', 'Esa fila ya está anulada.'); end if;
  v_error := seg_revisar_clave(p_clave);
  if v_error is not null then return jsonb_build_object('error', v_error, 'clave', true); end if;
  update fin_movimientos set anulado = true, anulado_motivo = trim(p_motivo) where id = p_id or origen_id = p_id;
  return jsonb_build_object('id', p_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Datos para las tablas dinámicas (respeta RLS)
--    Una fila por día (o mes), empresa, cuenta, concepto, detalle 1 y detalle 2,
--    con el importe con signo: + entra a esa cuenta, − sale.
-- ---------------------------------------------------------------------
create or replace function public.fin_cubo(p_desde date, p_hasta date, p_flujo text, p_por_mes boolean default false)
returns jsonb
language sql stable security invoker set search_path = public
as $$
  with efectos as (
    select m.*, m.cuenta_id as cta, case when m.tipo = 'ingreso' then m.importe else -m.importe end as valor, false as llega
    from fin_movimientos m join fin_cuentas c on c.id = m.cuenta_id and c.flujo = p_flujo
    where m.fecha between p_desde and p_hasta and not m.anulado and m.estado <> 'rechazado'
    union all
    select m.*, m.cuenta_destino_id, m.importe, true
    from fin_movimientos m join fin_cuentas c on c.id = m.cuenta_destino_id and c.flujo = p_flujo
    where m.fecha between p_desde and p_hasta and not m.anulado and m.tipo = 'transferencia' and m.estado = 'confirmado'
  ), filas as (
    select case when p_por_mes then date_trunc('month', e.fecha)::date else e.fecha end as dia,
           e.negocio_id as negocio, e.cta,
           case when p_flujo = 'menor' and e.llega then 'INGRESA.FLUJO.MAYOR' else coalesce(k.nombre, 'Transferencias') end as concepto,
           case when p_flujo = 'menor' and e.llega then 'CAJA' else coalesce(s.nombre, '(sin detalle)') end as detalle1,
           case when p_por_mes then null
                when p_flujo = 'menor' then e.responsable
                else coalesce(e.responsable, e.descripcion) end as detalle2,
           sum(e.valor) as importe, count(*) as cantidad
    from efectos e
    left join fin_subcategorias s on s.id = e.subcategoria_id
    left join fin_categorias k on k.id = s.categoria_id
    group by 1, 2, 3, 4, 5, 6, (e.valor > 0)  -- lo que entra y lo que sale no se mezclan
  )
  select coalesce(jsonb_agg(jsonb_build_array(dia, negocio, cta, concepto, detalle1, detalle2, importe, cantidad) order by dia), '[]') from filas
$$;

-- Versión de la base que espera la aplicación
create or replace function public.fin_version_bd()
returns int language sql immutable set search_path = public as $$ select 11 $$;

-- ---------------------------------------------------------------------
-- Permisos: las funciones nuevas, solo con sesión iniciada
-- ---------------------------------------------------------------------
revoke execute on function
  public.seg_revisar_clave(text), public.seg_cambiar_clave_correccion(text, text), public.seg_estado_clave(), public.seg_abrir_configuracion(text),
  public.seg_configuracion_abierta(), public.fin_guardar_fila(bigint, jsonb, jsonb, text), public.fin_anular_fila(bigint, text, text),
  public.fin_cubo(date, date, text, boolean), public.fin_version_bd()
from public, anon, authenticated;
grant execute on function
  public.seg_cambiar_clave_correccion(text, text), public.seg_estado_clave(), public.seg_abrir_configuracion(text),
  public.seg_configuracion_abierta(), public.fin_guardar_fila(bigint, jsonb, jsonb, text), public.fin_anular_fila(bigint, text, text),
  public.fin_cubo(date, date, text, boolean), public.fin_version_bd()
to authenticated;

-- ---------------------------------------------------------------------
-- Verificación
-- ---------------------------------------------------------------------
select 'conceptos de Flor (19 esperados)' as dato, count(*)::text as valor from public.fin_categorias where flujo = 'menor' and activo
union all select 'conceptos de la Sra. Ivi (20 esperados)', count(distinct nombre)::text from public.fin_categorias where flujo = 'mayor' and activo
union all select 'cuentas Culqi por depositar (3 esperadas)', count(*)::text from public.fin_cuentas where tipo = 'por_cobrar'
union all select 'usuarios con clave de corrección (3 esperados)', count(*)::text from public.seg_claves_correccion
union all select 'traslados sin concepto (0 esperados)', count(*)::text from public.fin_movimientos where tipo = 'transferencia' and subcategoria_id is null and flujo = 'mayor';
