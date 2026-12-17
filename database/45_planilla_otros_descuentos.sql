-- =====================================================================
-- 45 · Planilla: "otros descuentos" y factor de tardanza con más decimales
-- ---------------------------------------------------------------------
-- Las planillas históricas (2022 a 2026) traen descuentos que no tienen
-- columna propia (uniforme, certificado, multas, tardanzas en soles…):
-- se guardan juntos en otros_desc. El sueldo a pagar los resta igual que
-- los demás descuentos.
-- El factor de tardanza pasa a 4 decimales para que el monto de la
-- tardanza sea el mismo del Excel.
-- Requiere 17. Se puede repetir.
-- =====================================================================
alter table public.adm_planilla add column if not exists otros_desc numeric(12, 2) not null default 0;
alter table public.adm_planilla alter column factor_tardanza type numeric(8, 4);
