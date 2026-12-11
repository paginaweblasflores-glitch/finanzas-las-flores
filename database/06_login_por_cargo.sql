-- =====================================================================
-- 06 · Login por cargo (sin nombres personales)
-- ---------------------------------------------------------------------
-- La lista del login muestra solo el CARGO (Gerente General, Contadora ·
-- Flujo mayor, ...). La página ya no recibe nombres ni usuarios: cada
-- opción lleva un código interno anónimo (el id del perfil).
--
-- Las funciones anteriores (seg_usuarios_login, seg_correo_de_usuario)
-- dejan de estar disponibles para visitantes sin sesión.
--
-- Se puede ejecutar varias veces sin problema.
-- =====================================================================

-- Lista para el selector del login: código anónimo + cargo
create or replace function public.seg_cargos_login()
returns table (clave uuid, cargo text)
language sql stable security definer set search_path = public
as $$
  select id, cargo from org_perfiles where activo order by orden, cargo
$$;

-- Correo interno a partir del código anónimo (para Supabase Auth)
create or replace function public.seg_correo_de_perfil(p_clave uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select u.email
  from org_perfiles p join auth.users u on u.id = p.id
  where p.id = p_clave and p.activo
$$;

revoke execute on function public.seg_cargos_login() from public;
revoke execute on function public.seg_correo_de_perfil(uuid) from public;
grant execute on function public.seg_cargos_login() to anon, authenticated;
grant execute on function public.seg_correo_de_perfil(uuid) to anon, authenticated;

-- Las anteriores ya no se usan: nadie sin sesión puede pedir nombres
revoke execute on function public.seg_usuarios_login() from anon;
revoke execute on function public.seg_correo_de_usuario(text) from anon;

-- Verificación: debe listar solo cargos
select cargo from public.seg_cargos_login();
