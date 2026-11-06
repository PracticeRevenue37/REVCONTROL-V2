ALTER TABLE public.email_outbox ADD COLUMN IF NOT EXISTS send_after timestamptz;
CREATE INDEX IF NOT EXISTS email_outbox_org_template_idx ON public.email_outbox(org_id, template, created_at);

-- One upload-problem email per batch: merge into the pending email, 30-minute follow-up after a send, max 5 per practice per day.
CREATE OR REPLACE FUNCTION public.queue_upload_problem(p_org uuid, p_file_created timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.email_outbox; v_to text := public.owner_email(p_org); v_last timestamptz; v_since timestamptz;
BEGIN
  IF v_to IS NULL THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('upload_problem:' || p_org));
  SELECT * INTO r FROM email_outbox WHERE org_id = p_org AND template = 'upload_problem' AND status = 'pending' AND attempts = 0
    ORDER BY id DESC LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    v_since := least(coalesce((r.data->>'since')::timestamptz, p_file_created), p_file_created);
    UPDATE email_outbox SET
      data = data || jsonb_build_object('count', coalesce((data->>'count')::int, 1) + 1, 'since', v_since,
        'total', (SELECT count(*) FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND created_at >= v_since)),
      send_after = CASE WHEN data->>'follow_up' = 'true' THEN send_after
                        ELSE greatest(send_after, least(now() + interval '2 minutes', created_at + interval '30 minutes')) END
    WHERE id = r.id;
    RETURN;
  END IF;
  IF (SELECT count(*) FROM email_outbox WHERE org_id = p_org AND template = 'upload_problem'
        AND created_at > now() - interval '24 hours' AND status <> 'expired') >= 5 THEN RETURN; END IF;
  SELECT max(sent_at) INTO v_last FROM email_outbox WHERE org_id = p_org AND template = 'upload_problem'
    AND status = 'sent' AND sent_at > now() - interval '30 minutes';
  INSERT INTO email_outbox (org_id, to_email, template, data, dedupe_key, send_after)
  VALUES (p_org, v_to, 'upload_problem', jsonb_build_object('path', '/app/upload', 'count', 1, 'since', p_file_created,
      'follow_up', v_last IS NOT NULL, 'practice', (SELECT name FROM organizations WHERE id = p_org),
      'total', (SELECT count(*) FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND created_at >= p_file_created)),
    'upload_problem:' || p_org || ':' || extract(epoch FROM clock_timestamp()),
    coalesce(v_last + interval '30 minutes', now() + interval '2 minutes'));
END $$;
REVOKE ALL ON FUNCTION public.queue_upload_problem(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_upload_problem(uuid, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.email_on_file() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF new.status IN ('needs_mapping','failed') AND new.status IS DISTINCT FROM old.status AND new.parent_file_id IS NULL THEN
    PERFORM public.queue_upload_problem(new.org_id, new.created_at);
  END IF;
  RETURN new;
END $$;