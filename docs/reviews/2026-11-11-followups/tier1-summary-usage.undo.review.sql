-- REVIEW ONLY. Stop summary usage writers before running this undo.
-- Do not destroy collected usage. If rows exist, preserve/export them and review a
-- separate retirement plan; this undo refuses to proceed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.ai_summary_calls LIMIT 1) THEN
    RAISE EXCEPTION 'UNDO_BLOCKED_USAGE_ROWS_EXIST';
  END IF;
END $$;
DROP TABLE public.ai_summary_calls;
-- Its policy, index and comment are removed with the empty table.