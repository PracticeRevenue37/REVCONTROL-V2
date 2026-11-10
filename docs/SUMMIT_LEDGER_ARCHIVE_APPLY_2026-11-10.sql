-- Snapshot only; no ledger/event deletion or rebuild.
CREATE TABLE public.ledger_archive_20261110 (
 org_id uuid NOT NULL,
 source_kind text NOT NULL CHECK (source_kind IN ('ledger','recovery_event')),
 source_id text NOT NULL,
 snapshot jsonb NOT NULL,
 archived_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_kind,source_id),
 CHECK(org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'::uuid)
);
GRANT ALL ON public.ledger_archive_20261110 TO service_role;
ALTER TABLE public.ledger_archive_20261110 ENABLE ROW LEVEL SECURITY;
-- No browser grants or policies: archive is service-only, deny by default.
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations WHERE id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd' AND is_test)
 THEN RAISE EXCEPTION 'SUMMIT_TEST_REQUIRED'; END IF;
 IF (SELECT count(*) FROM public.recovery_ledger WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd')<>817
 THEN RAISE EXCEPTION 'SUMMIT_LEDGER_COUNT_DRIFT'; END IF;
END $$;
INSERT INTO public.ledger_archive_20261110(org_id,source_kind,source_id,snapshot)
SELECT l.org_id,'ledger',l.id::text,to_jsonb(l) FROM public.recovery_ledger l
WHERE l.org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
INSERT INTO public.ledger_archive_20261110(org_id,source_kind,source_id,snapshot)
SELECT l.org_id,'recovery_event',e.id::text,to_jsonb(e) FROM public.recovery_events e
JOIN public.recovery_ledger l ON l.id=e.ledger_id
WHERE l.org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
DO $$ BEGIN
 IF (SELECT count(*) FROM public.ledger_archive_20261110 WHERE source_kind='ledger')<>817
 OR (SELECT count(*) FROM public.ledger_archive_20261110 WHERE source_kind='recovery_event')<>3
 THEN RAISE EXCEPTION 'SUMMIT_ARCHIVE_COUNT_DRIFT'; END IF;
END $$;