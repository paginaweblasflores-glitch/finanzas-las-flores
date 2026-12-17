-- =====================================================================
-- 39 · Lo real de SUNAT por mes (para el Pronóstico contable)
-- ---------------------------------------------------------------------
-- Resúmenes mensuales de los Excel «SUNAT» de cada año: lo declarado
-- (ventas, IGV), lo pagado a SUNAT (renta, IGV, EsSalud, ONP, AFP…) y los
-- gastos del mes (compras, planilla, liquidaciones, cuotas, alquileres).
-- Sin detalle de boletas, facturas ni trabajadores.
-- Lee: gerencia y el jefe contable de esa empresa. Escribe: solo gerencia.
-- Requiere 29. Se puede repetir. No cambia nada de lo que ya existe.
-- =====================================================================
begin;

create table if not exists public.pro_reales (
  negocio_id smallint not null references public.org_negocios (id),
  anio       smallint not null check (anio between 2020 and 2100),
  mes        smallint not null check (mes between 1 and 12),
  concepto   text not null check (concepto ~ '^[a-z0-9_]{2,40}$'),
  importe    numeric(14, 2) not null,
  primary key (negocio_id, anio, mes, concepto)
);

alter table public.pro_reales enable row level security;

drop policy if exists pro_reales_leer on public.pro_reales;
create policy pro_reales_leer on public.pro_reales for select to authenticated
  using (seg_es_gerente() or negocio_id = pro_mi_negocio());
drop policy if exists pro_reales_escribir on public.pro_reales;
create policy pro_reales_escribir on public.pro_reales for all to authenticated
  using (seg_es_gerente()) with check (seg_es_gerente());

grant select, insert, update, delete on public.pro_reales to authenticated;

commit;

select 'lo real de SUNAT listo' as estado;
