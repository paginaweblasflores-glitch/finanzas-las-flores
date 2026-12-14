-- 16 · El cargo de Flor pasa a «Jefe Contable» (así aparece en el ingreso y en su perfil).
-- Solo cambia el nombre del cargo: su usuario, su clave y sus registros siguen igual. Se puede repetir.
update public.org_perfiles set cargo = 'Jefe Contable' where usuario = 'flor';

-- Verificación: los tres cargos del ingreso
select cargo from public.seg_cargos_login();
