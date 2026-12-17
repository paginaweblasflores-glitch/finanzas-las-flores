-- =====================================================================
-- 41 · Servicios pagados en lo real del Pronóstico contable
-- ---------------------------------------------------------------------
-- Cada servicio (luz, agua, internet y teléfono, celulares y otros) se
-- guarda en pro_reales con su nombre visible en «etiqueta». Los nombres
-- son neutros: sin números de celular ni nombres de personas.
-- Requiere 39. Se puede repetir. No cambia nada de lo que ya existe.
-- =====================================================================
begin;

alter table public.pro_reales add column if not exists etiqueta text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'pro_reales_etiqueta_largo') then
    alter table public.pro_reales add constraint pro_reales_etiqueta_largo
      check (etiqueta is null or length(etiqueta) between 2 and 60);
  end if;
end
$$;

commit;

select 'servicios en lo real listo' as estado;
