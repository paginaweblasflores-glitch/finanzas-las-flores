-- =====================================================================
-- 14 · MAYÚSCULAS Y CORRECCIONES
-- Se puede ejecutar más de una vez. Requiere el 11.
--
-- 1. Todo lo que se escribe en las hojas se guarda en MAYÚSCULAS (también lo ya registrado).
-- 2. Mes en curso: se corrige y se anula sin contraseña.
--    Mes finalizado o cerrado por gerencia: se pide la contraseña de corrección.
--    Cada cambio sigue quedando en el historial de gerencia.
-- =====================================================================
begin;

-- Mes anterior al actual, o cerrado por gerencia
create or replace function public.fin_mes_finalizado(p_flujo text, p_fecha date)
returns boolean
language sql stable security definer set search_path = public
as $$
  select date_trunc('month', p_fecha) < date_trunc('month', now() at time zone 'America/Lima')
      or not fin_periodo_abierto(p_flujo, p_fecha)
$$;

-- Validaciones de cada movimiento
create or replace function public.fin_mov_validar()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_cat  fin_categorias%rowtype;
  v_cta  fin_cuentas%rowtype;
begin
  -- Todo lo escrito se guarda en mayúsculas
  new.descripcion    := upper(new.descripcion);
  new.responsable    := upper(new.responsable);
  new.comprobante    := upper(new.comprobante);
  new.anulado_motivo := upper(new.anulado_motivo);
  new.nota_estado    := upper(new.nota_estado);

  -- Período cerrado: solo gerencia, o quien ya escribió la contraseña de corrección (solo dura esa operación)
  if coalesce(current_setting('app.con_clave', true), '') <> 'si' and not seg_es_gerente() and coalesce(auth.uid()::text, '') <> '' then
    if not fin_periodo_abierto(new.flujo, new.fecha) then
      raise exception 'El mes de % ya está cerrado. Pide a gerencia que lo abra.', to_char(new.fecha, 'MM/YYYY');
    end if;
    if tg_op = 'UPDATE' and not fin_periodo_abierto(old.flujo, old.fecha) then
      raise exception 'El mes de % ya está cerrado.', to_char(old.fecha, 'MM/YYYY');
    end if;
  end if;

  -- La cuenta de origen debe ser del mismo flujo
  select * into v_cta from fin_cuentas where id = new.cuenta_id;
  if v_cta.flujo <> new.flujo then
    raise exception 'La cuenta "%" no pertenece al flujo %.', v_cta.nombre, new.flujo;
  end if;

  -- El concepto debe corresponder al flujo y al tipo
  if new.tipo <> 'transferencia' then
    select c.* into v_cat
    from fin_subcategorias s join fin_categorias c on c.id = s.categoria_id
    where s.id = new.subcategoria_id;
    if v_cat.flujo <> new.flujo or v_cat.tipo <> new.tipo then
      raise exception 'El concepto elegido no corresponde a un % del flujo %.', new.tipo, new.flujo;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    new.actualizado_en := now();
    new.actualizado_por := auth.uid();
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
  end if;
  return new;
end;
$$;

-- Guarda una fila de la hoja: nueva (p_id null) o corregida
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
    -- Mes en curso: se corrige libremente. Mes finalizado o cerrado (el de antes o el nuevo): con la contraseña
    if fin_mes_finalizado(v_flujo, v_antes.fecha) or fin_mes_finalizado(v_flujo, m.fecha) then
      v_error := seg_revisar_clave(p_clave);
      if v_error is not null then return jsonb_build_object('error', v_error, 'clave', true); end if;
      perform set_config('app.con_clave', 'si', true);
    end if;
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
  if fin_mes_finalizado(v_flujo, v_antes.fecha) then
    v_error := seg_revisar_clave(p_clave);
    if v_error is not null then return jsonb_build_object('error', v_error, 'clave', true); end if;
    perform set_config('app.con_clave', 'si', true);
  end if;
  update fin_movimientos set anulado = true, anulado_motivo = trim(p_motivo) where id = p_id or origen_id = p_id;
  return jsonb_build_object('id', p_id);
end;
$$;

-- La pantalla comprueba la contraseña antes de abrir la fila (mismo bloqueo de 10 minutos al quinto error)
revoke execute on function public.seg_revisar_clave(text), public.fin_mes_finalizado(text, date) from public, anon, authenticated;
grant execute on function public.seg_revisar_clave(text) to authenticated;

-- Lo ya registrado, a mayúsculas. Es solo formato: no llena el historial de cambios
alter table public.fin_movimientos disable trigger user;
update public.fin_movimientos set
  descripcion = translate(upper(descripcion), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
  responsable = translate(upper(responsable), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
  comprobante = translate(upper(comprobante), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
  anulado_motivo = translate(upper(anulado_motivo), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
  nota_estado = translate(upper(nota_estado), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ')
where (descripcion, responsable, comprobante, anulado_motivo, nota_estado) is distinct from
      (translate(upper(descripcion), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
       translate(upper(responsable), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
       translate(upper(comprobante), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
       translate(upper(anulado_motivo), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'),
       translate(upper(nota_estado), 'áéíóúüñ', 'ÁÉÍÓÚÜÑ'));
alter table public.fin_movimientos enable trigger user;

commit;

-- Verificación
select 'registros con minúsculas (0 esperado)' as dato, count(*)::text as valor from public.fin_movimientos
where concat(descripcion, responsable, comprobante, anulado_motivo, nota_estado) ~ '[a-záéíóúüñ]'
union all select 'mes en curso pide contraseña (false esperado)', public.fin_mes_finalizado('mayor', (now() at time zone 'America/Lima')::date)::text;
