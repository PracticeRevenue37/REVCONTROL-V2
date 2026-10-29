-- Audit engine jobs run server-side as service_role through the Data API, which inherited the
-- 8-second statement/lock limit meant for browser requests. Engines were cancelled after ~8 s
-- (ENGINE_TIMEOUT) and runs never finished. Give the server role the documented 5-minute job
-- limit (plus margin); the worker still cancels anything past 5 minutes. No engine SQL changes.
alter role service_role set statement_timeout = '330s';
alter role service_role set lock_timeout = '60s';
notify pgrst, 'reload config';