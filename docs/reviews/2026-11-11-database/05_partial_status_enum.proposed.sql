-- PROPOSED ONLY; commit separately BEFORE the dependent migration.
ALTER TYPE public.run_status ADD VALUE IF NOT EXISTS 'partial';
