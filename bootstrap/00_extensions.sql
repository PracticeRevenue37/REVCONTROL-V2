-- 00_extensions.sql: run first on the NEW project as postgres. Versions on Cloud 2026-12-07:
-- pg_cron 1.6.4, pg_net 0.20.4, pgcrypto 1.3, pgmq 1.5.1, supabase_vault 0.3.1, uuid-ossp 1.1, pg_stat_statements 1.11
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pgmq;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
