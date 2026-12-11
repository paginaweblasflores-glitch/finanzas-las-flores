-- =====================================================================
-- 10 · Notificaciones vistas
-- ---------------------------------------------------------------------
-- Al hacer clic en una notificación, esta se guarda como vista para ese
-- usuario y deja de aparecer en «Avisos» (en cualquier equipo).
-- Cada usuario solo ve y guarda las suyas.
-- Se puede ejecutar varias veces sin problema.
-- =====================================================================

create table if not exists public.org_notificaciones_vistas (
  perfil_id uuid not null references public.org_perfiles (id) on delete cascade,
  clave     text not null check (char_length(clave) between 1 and 80),
  visto_en  timestamptz not null default now(),
  primary key (perfil_id, clave)
);

alter table public.org_notificaciones_vistas enable row level security;

drop policy if exists org_notif_propias on public.org_notificaciones_vistas;
create policy org_notif_propias on public.org_notificaciones_vistas
  for all to authenticated
  using (perfil_id = auth.uid())
  with check (perfil_id = auth.uid());

grant select, insert, update, delete on public.org_notificaciones_vistas to authenticated;

-- Verificación
select 'tabla de notificaciones vistas' as dato,
       has_table_privilege('authenticated', 'public.org_notificaciones_vistas', 'insert')::text as valor,
       'true esperado' as referencia;
