REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.appeals, public.appeal_status_events FROM PUBLIC, anon, authenticated, sandbox_exec;
ALTER POLICY "appeal events read" ON public.appeal_status_events USING (public.is_internal_reviewer() AND can_manage_actions(org_id));
ALTER POLICY "appeals read" ON public.appeals USING (public.is_internal_reviewer() AND can_manage_actions(org_id));
-- Guard the reviewed baseline and reproduce the saved authorization-only definitions without rewriting their financial logic.
DO $migration$
DECLARE r record; v_oid oid; v_definition text; v_changed text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.engine_settings WHERE key='uploads.accept_real' AND value='false'::jsonb) THEN RAISE EXCEPTION 'UPLOADS_MUST_STAY_OFF'; END IF;
 FOR r IN SELECT * FROM (VALUES
 ('appeal_letter_source(uuid)','df1f29c50ebc601b495900199882c38f'),
 ('appeal_link_remit(uuid,uuid)','7dcfaea40672041d8e3c835060229995'),
 ('appeal_remit_candidates(uuid)','11eff5e2daf7471850117ff2190abb5f'),
 ('appeal_save_letter(uuid,text,boolean)','78a46e3bd6f4bbc5d745fb320d82485d'),
 ('appeal_set_attachment(uuid,text,boolean)','d8655db153013c9ba819749473a7c495'),
 ('appeal_set_status(uuid,text,date,numeric)','c2bf95daf94a681f7e46ef05472af538'),
 ('appeal_start(uuid)','3163f61d61deb9d27df09b9899d55a2d'),
 ('appeal_status_export(uuid)','55f4b8cfdc06477161535035c4d799b6'),
 ('appeal_workbench(uuid)','105b639679f2fa90ddfd4338872d811a'),
 ('appeal_write_off_recovery(uuid)','d57c59112cdbe0c877bc9a6a89ec1b43')
 ) AS t(signature, expected_hash) LOOP
 v_oid := to_regprocedure('public.' || r.signature);
 IF v_oid IS NULL THEN RAISE EXCEPTION 'APPEALS_BASELINE_MISSING'; END IF;
 v_definition := pg_get_functiondef(v_oid);
 IF md5(v_definition) <> r.expected_hash THEN RAISE EXCEPTION 'APPEALS_BASELINE_CHANGED'; END IF;
 v_changed := regexp_replace(v_definition, 'public\.can_manage_actions\((a\.org_id|v_org|p_org)\)', '(public.is_internal_reviewer() AND public.can_manage_actions(\1))', 'g');
 IF v_changed = v_definition THEN RAISE EXCEPTION 'APPEALS_GUARD_NOT_REPLACED'; END IF;
 EXECUTE v_changed;
 END LOOP;
END $migration$;