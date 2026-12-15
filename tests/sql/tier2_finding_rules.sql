-- Disposable database only, after 0198 is applied there. Everything is rolled back; all rows are synthetic.
BEGIN;
DO $$ BEGIN
 IF current_setting('revlens.disposable',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED'; END IF;
END $$;
CREATE FUNCTION pg_temp.visit(o uuid, r uuid, p uuid, lines jsonb, result jsonb, valid boolean DEFAULT true, ocr boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql AS $f$
DECLARE c uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); l jsonb; i int:=0;
BEGIN
 INSERT INTO claims(id,org_id,provider_id,dos) VALUES(c,o,p,'2026-05-22');
 FOR l IN SELECT * FROM jsonb_array_elements(lines) LOOP i:=i+1;
  INSERT INTO claim_lines(claim_id,org_id,line_no,cpt,modifiers,paid)
  VALUES(c,o,i,l->>'cpt',ARRAY(SELECT jsonb_array_elements_text(coalesce(l->'mods','[]'))),(l->>'paid')::numeric);
 END LOOP;
 INSERT INTO sample_encounters(id,run_id,org_id,claim_id,provider_id,note_status,review_status) VALUES(e,r,o,c,p,'uploaded','pending');
 INSERT INTO chart_notes(sample_encounter_id,org_id,ocr_used) VALUES(e,o,ocr);
 INSERT INTO ai_reviews(id,sample_encounter_id,org_id,model,result,valid) VALUES(a,e,o,'synthetic',result,valid);
 PERFORM public.create_chart_findings(e, a);
 RETURN e;
END $f$;
DO $$
DECLARE o uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); pv uuid:=gen_random_uuid(); pt uuid:=gen_random_uuid(); px uuid:=gen_random_uuid();
 ev uuid; et uuid; e uuid; f record; n int; s record; v_line uuid;
 fix text:='Have the rendering provider sign and date the note, or add a dated attestation under your late-entry policy, and require provider sign-off in the EHR before a visit is billed.';
BEGIN
 INSERT INTO organizations(id,name,is_test) VALUES(o,'Synthetic Tier 2 Practice (TEST)',true);
 INSERT INTO providers(id,org_id,full_name) VALUES(pv,o,'Synthetic Provider V'),(pt,o,'Synthetic Provider T'),(px,o,'Synthetic Provider X');
 INSERT INTO audit_runs(id,org_id,tier,status,period_start,period_end) VALUES(r,o,2,'qa_pending','2026-01-01','2026-12-31');

 -- Rule from the request: 99214-25 with "E/M not supported" and "Modifier 25 not supported" counts $120.12 once.
 ev:=pg_temp.visit(o,r,pv,'[{"cpt":"99214","mods":["25"],"paid":120.12}]',
  '{"em_review":{"variance":"unsupported","billed_code":"99214","supported_code":null,"confidence":0.95,"rationale":"synthetic"},
    "modifier_review":[{"cpt":"99214","modifier":"25","supported":false,"reason":"Synthetic reason.","confidence":0.95}]}');
 IF (SELECT dollar_impact FROM findings WHERE sample_encounter_id=ev AND category='em_level')<>120.12 THEN RAISE EXCEPTION 'EM_DOLLARS_CHANGED'; END IF;
 SELECT * INTO f FROM findings WHERE sample_encounter_id=ev AND category='modifier';
 IF f.dollar_impact<>0 OR f.direction<>'overcode' OR f.severity<>'high' OR f.evidence->>'variance'<>'unsupported'
    OR f.detail<>'Synthetic reason. Dollars are counted once, on the E/M or procedure finding for this claim line.' THEN
  RAISE EXCEPTION 'SAME_LINE_MODIFIER_NOT_ZEROED: % % %',f.dollar_impact,f.direction,f.detail; END IF;

 -- Rule from the request: 12031-51 with "Procedure not supported" and "Modifier 51 not supported" counts $184 once,
 -- and modifier 51 is info / $0, never overcode.
 et:=pg_temp.visit(o,r,pt,'[{"cpt":"17311","paid":700},{"cpt":"12031","mods":["51"],"paid":184}]',
  '{"procedure_review":[{"variance":"unsupported","billed_cpt":"12031","supported_cpt":"12031","units_billed":1,"units_supported":0,"confidence":0.5,"rationale":"synthetic"}],
    "modifier_review":[{"cpt":"12031","modifier":"51","supported":false,"reason":"Not required for Medicare.","confidence":0.6}]}');
 IF (SELECT dollar_impact FROM findings WHERE sample_encounter_id=et AND category='procedure')<>184 THEN RAISE EXCEPTION 'PROCEDURE_DOLLARS_CHANGED'; END IF;
 SELECT * INTO f FROM findings WHERE sample_encounter_id=et AND category='modifier';
 IF f.dollar_impact<>0 OR f.direction<>'info' OR f.severity<>'low' OR f.evidence->>'variance'<>'match' OR NOT (f.evidence->>'payment_neutral')::boolean
    OR f.detail<>'Not required for Medicare. Modifier 51 does not change payment, so this is information only.' THEN
  RAISE EXCEPTION 'MODIFIER_51_NOT_INFO: % % %',f.dollar_impact,f.direction,f.detail; END IF;

 -- Modifier 51 alone on a line is still info / $0; any other modifier alone keeps overcode with the line's dollars.
 e:=pg_temp.visit(o,r,px,'[{"cpt":"11102","mods":["51"],"paid":90},{"cpt":"17000","mods":["59"],"paid":75}]',
  '{"modifier_review":[{"cpt":"11102","modifier":"-51","supported":false,"reason":"r","confidence":0.9},
                       {"cpt":"17000","modifier":"59","supported":false,"reason":"r","confidence":0.9}]}');
 IF NOT EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND title='Modifier -51 on 11102 not supported' AND direction='info' AND dollar_impact=0) THEN RAISE EXCEPTION 'LONE_MODIFIER_51_NOT_INFO'; END IF;
 IF NOT EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND title='Modifier 59 on 17000 not supported' AND direction='overcode' AND severity='high' AND dollar_impact=75 AND detail='r') THEN RAISE EXCEPTION 'OTHER_MODIFIER_CHANGED'; END IF;

 -- Signature rule: flag true always makes exactly one compliance / high / $0 finding with the fix text, no second review.
 e:=pg_temp.visit(o,r,px,'[{"cpt":"99213","paid":80}]','{"_checks":{"signature_missing":true,"evidence_missing":[]},"documentation_gaps":["synthetic gap"]}');
 SELECT count(*) INTO n FROM findings WHERE sample_encounter_id=e AND category='signature_missing';
 SELECT * INTO f FROM findings WHERE sample_encounter_id=e AND category='signature_missing';
 IF n<>1 OR f.direction<>'compliance' OR f.severity<>'high' OR f.dollar_impact<>0 OR f.fix_recommendation IS DISTINCT FROM fix
    OR f.title<>'Note not signed: no provider signature or attestation line found' OR f.evidence ? 'variance'
    OR (f.evidence->>'needs_human_attention')::boolean OR NOT (f.evidence->>'deterministic')::boolean THEN
  RAISE EXCEPTION 'SIGNATURE_FINDING_WRONG: % % % %',n,f.direction,f.severity,f.fix_recommendation; END IF;
 IF NOT EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND category='documentation_gap') THEN RAISE EXCEPTION 'GAP_FINDING_LOST'; END IF;
 -- AI failed: the signature finding is still created next to the manual-review finding.
 e:=pg_temp.visit(o,r,px,'[{"cpt":"99213","paid":80}]','{"error":"TIMEOUT","_checks":{"signature_missing":true}}',false);
 IF (SELECT count(*) FROM findings WHERE sample_encounter_id=e AND category IN ('signature_missing','ai_unavailable'))<>2
    OR (SELECT review_status FROM sample_encounters WHERE id=e)<>'ai_failed' THEN RAISE EXCEPTION 'SIGNATURE_LOST_WHEN_AI_FAILED'; END IF;
 -- Retries exhausted (no review id passed): the newest saved review row still supplies the flag.
 DELETE FROM findings WHERE sample_encounter_id=e;
 n:=public.create_chart_findings(e,NULL);
 IF n<>2 OR NOT EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND category='signature_missing') THEN RAISE EXCEPTION 'SIGNATURE_LOST_WITHOUT_REVIEW_ID: %',n; END IF;
 -- Scanned note: finding plus needs attention.
 e:=pg_temp.visit(o,r,px,'[{"cpt":"99213","paid":80}]','{"_checks":{"signature_missing":true}}',true,true);
 IF NOT (SELECT (evidence->>'needs_human_attention')::boolean FROM findings WHERE sample_encounter_id=e AND category='signature_missing') THEN RAISE EXCEPTION 'OCR_SIGNATURE_NOT_FLAGGED'; END IF;
 -- Signed note, or a review saved before the worker change: no signature finding.
 e:=pg_temp.visit(o,r,px,'[{"cpt":"99213","paid":80}]','{"_checks":{"signature_missing":false}}');
 IF EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND category='signature_missing') THEN RAISE EXCEPTION 'SIGNED_NOTE_FLAGGED'; END IF;
 e:=pg_temp.visit(o,r,px,'[{"cpt":"99213","paid":80}]','{"_checks":{"evidence_missing":[]}}');
 IF EXISTS(SELECT 1 FROM findings WHERE sample_encounter_id=e AND category='signature_missing') THEN RAISE EXCEPTION 'MISSING_FLAG_TREATED_AS_UNSIGNED'; END IF;

 -- Scoring: dollars once per claim line even when a coder adds a second finding with dollars on the same line.
 SELECT claim_line_id INTO v_line FROM findings WHERE sample_encounter_id=et AND category='procedure';
 INSERT INTO findings(run_id,org_id,engine,category,title,provider_id,claim_line_id,sample_encounter_id,direction,severity,dollar_impact,evidence)
 VALUES(r,o,'chart_review','modifier','Coder-added duplicate',pt,v_line,et,'overcode','high',184,'{}');
 UPDATE findings SET dollar_impact=120.12 WHERE sample_encounter_id=ev AND category='modifier'; -- a hand edit must not double count either
 UPDATE findings SET status='qa_accepted' WHERE run_id=r;
 PERFORM public.score_tier2(r);
 SELECT * INTO s FROM provider_scores WHERE run_id=r AND provider_id=pv;
 -- 99214-25 is two checks (level and modifier 25): two errors, dollars once.
 IF s.overcode_sample_usd<>120.12 OR s.lines_reviewed<>2 OR s.accuracy_pct<>0 THEN RAISE EXCEPTION 'TESTVALE_SCORE: % % %',s.overcode_sample_usd,s.lines_reviewed,s.accuracy_pct; END IF;
 SELECT * INTO s FROM provider_scores WHERE run_id=r AND provider_id=pt;
 -- 12031-51 is one check: one error and $184 once; modifier 51 and the duplicate add nothing.
 IF s.overcode_sample_usd<>184 OR s.lines_reviewed<>2 OR s.accuracy_pct<>50 OR s.overcode_pct<>50 THEN RAISE EXCEPTION 'TESTANI_SCORE: % % %',s.overcode_sample_usd,s.lines_reviewed,s.accuracy_pct; END IF;
 SELECT * INTO s FROM provider_scores WHERE run_id=r AND provider_id=px;
 -- only the lone modifier 59 ($75) is a coding error; signature and modifier 51 findings stay out of dollars and accuracy
 IF s.overcode_sample_usd<>75 OR s.undercode_sample_usd<>0 THEN RAISE EXCEPTION 'OTHER_PROVIDER_SCORE: %',s.overcode_sample_usd; END IF;
 IF ((SELECT totals->>'overcode_sample_usd' FROM audit_runs WHERE id=r))::numeric<>379.12 THEN RAISE EXCEPTION 'RUN_OVERCODE_TOTAL: %',(SELECT totals FROM audit_runs WHERE id=r); END IF;
 -- accepted unsigned-note findings are documentation risk items
 IF ((SELECT totals->'compliance_items'->>'high' FROM audit_runs WHERE id=r))::int < 3 THEN RAISE EXCEPTION 'SIGNATURE_NOT_IN_RISK_ITEMS'; END IF;
END $$;
ROLLBACK;
SELECT 'tier2_finding_rules: passed' AS result;
