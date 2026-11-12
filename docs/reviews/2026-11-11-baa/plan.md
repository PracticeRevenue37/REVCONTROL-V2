# BAA version 2026-11-10 — approval review

## Status and boundaries
Approved text preparation only: inactive canonical module added; no SQL applied, active signing/version unchanged, no email sent, no signing or upload run, nothing published. Real uploads confirmed OFF. Fiza confirmed the lawyer-approved PDF and final liability amounts on November 12; only their square brackets are removed.

## Agreement and signing
- Preserve sections 1–9 word for word in `src/data/baa/2026-11-10.ts`; retain the old 2026-09 text for historical downloads. Exclude the byline and repeating page furniture, not legal text.
- Use one canonical text serialization and SHA-256 for web and PDF. All eight pages independently compared; canonical hash is `91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0`. Serialization is documented in the inactive module and result report.
- Source PDF SHA-256: `5a92c0bc7d5d33e024a3bd9fe06e82f0d284837473497f901a09d441550266f0`.
- Final approved amounts: `Five Thousand Dollars ($5,000)` and `Twenty-Five Thousand Dollars ($25,000)`. Remove only their enclosing square brackets; do not shorten or change any other word/name. No unconfirmed-amount warning in the new version.
- Scrollable agreement followed by practice legal name (prefilled), address, NPI or Tax ID, signer name, title, account email (read-only), and typed `/s/ Name` signature. Keep the existing read-to-end requirement and disable **I Agree** until all required fields, signature and the exact authority checkbox are complete.
- Checkbox: “I have read and agree to this Business Associate Agreement and I am authorized to sign for this practice”.
- Authenticated server handler verifies the current live owner/session/organization, validates fields and NPI or Tax ID, pins version/text hash, takes email from the verified account and IP from trusted hosting headers. Never trust browser-supplied email, account, IP, timestamp or hash. Fail safely if reliable IP is unavailable; database supplies UTC time.
- Nov12 revision: prefill the organization's group NPI; strip spaces/dashes before 9/10-digit validation in handler and SQL. Preserve later lead_status: only NULL/empty/signed_up may become baa_signed. Legacy sign_baa will raise “Please sign the current BAA” after coordinated rollout; capture its exact definition/grants for undo.

## Storage, email and re-acceptance
- Use existing `baa_agreements` for version, signer account/name/title, UTC signing time, IP and PDF path. Store new sensitive snapshot fields in a service-only companion table rather than making Tax ID/address visible through existing member SELECT access.
- Render from the signed version’s canonical text, not whichever version is currently active. Fill all nine Section 9 placeholders from the immutable acceptance snapshot. Preserve UControl’s column including `/s/ Touseef Riaz (electronic signature)`, CEO title and November 10, 2026 date.
- Store privately at `<org>/baa/<agreement-id>.pdf`, record PDF hash and do not overwrite an existing signed copy. Download the existing PDF, with owner/admin checks, fresh verification and audit logging.
- Signing never fails because email delivery is unavailable. Existing nonblocking email trigger remains; update the worker to use the exact queued `agreement_id`, wait for the stored PDF, and never send a BAA confirmation without its attachment. This fixes today’s latest-agreement lookup and attachment-failure fallthrough. Preserve once-only signer/owner recipient handling and test-email allowlisting.
- Current-version helper gates onboarding, upload batches, registration and browser storage without altering existing policies. A file-insertion backstop covers connector/service paths currently checking only any historical BAA. Old acceptance records are retained, never relabelled.
- Test organizations signed on 2026-09 must re-accept before uploading. Enforcement applies to current-version acceptance, not a UI-only flag; real uploads stay OFF. Do not rerun Summit or generate replacement audit data.
- Upload warning exactly: “Don't upload psychotherapy notes, substance use disorder (Part 2) records, Social Security numbers or payment card data.”
- Admin organization page lists each version, UTC date, signer and that agreement’s PDF link; the bracketed-amount warning stays visible.
- Nov12 rollout: apply migration and publish the new screen/handler as one coordinated maintenance window; the new has_signed_baa requirement is immediate. Fiza publishes, not the agent; real uploads stay OFF. Keep files_baa_current unconditional: no service-role, TEST, synthetic or transaction-marker bypass. Summit remains a normal org; its owner re-accepts after publication and file-inserting synthetic paths stay blocked until then.

## Implementation file list (after approval)
| File | Change |
|---|---|
| `src/data/baa/2026-11-10.ts` (new) | Canonical sections/table, hash and pending-amount metadata |
| `src/data/baa/2026-09.ts` (new), `src/data/baa.ts` | Archive old text; select explicitly by version |
| `src/lib/constants.ts` | Current version after coordinated acceptance rollout |
| `src/pages/portal/Baa.tsx` | Required fields, exact consent, signature and signed status |
| `src/pages/portal/Onboarding.tsx` | Reuse current-version acceptance status/form |
| `src/backend/fns/baa-download.server.ts` | Authenticated signing action, private snapshot/PDF retrieval |
| `src/backend/fns/email-delivery.server.ts` | Version-specific Unicode-safe PDF/table rendering |
| `src/backend/fns/send-email.server.ts` | Exact-agreement attachment; deferred delivery until PDF exists |
| `src/pages/portal/Upload.tsx` | Exact prohibited-data warning |
| `src/pages/admin/OrgDetail.tsx` | Per-agreement PDF link and pending amounts |
| Generated types + next numbered migration mirror | Only after approved database application |
| `tests/baa-download.test.ts` and focused signing/PDF tests | Synthetic acceptance, privacy, email and version tests |
| `tests/sql/role_isolation_matrix.sql` | Deny new snapshot table/helper access for non-service roles |

## Synthetic fixture setup (after backup authorization)
Update `tests/sql/financial_preservation.sql`, `tests/sql/upload_replace_atomic_and_appeals_export.sql` and `tools/ci_golden_engine.ts` to provision a valid synthetic 2026-11-10 agreement plus linked details before file insertion. Create both in one transaction, with valid synthetic signer, IP, matching signature, authority and canonical text hash. Test missing agreement, missing details and old-version refusal, including service-role/TEST writers; then complete-current-acceptance success under existing upload restrictions. Never create Summit's acceptance on its owner's behalf. No fixture implementation or executable checks yet.

## Acceptance checks
Synthetic organizations only: all incomplete forms blocked; spoofed email/hash/IP refused; current-version and stale-version paths; concurrent duplicate acceptance; acceptance timestamp/account/hash/snapshot recorded; legacy signing cannot bypass new metadata; cross-org access refused; PDF text/table/hash and private path verified; failed email never undoes signing; confirmation never sent without attachment; history unchanged; old version PDF stays old; connector/browser upload bypass attempts denied. Inspect PDF pages visually and test form/admin at 390/1024/1440 and WCAG AA. Run full suite and catalog/grant/no-unrelated-change checks. No audit rerun or publication.

## SQL and undo
The complete statements below are proposals, not registered migrations. The additive table avoids widening existing BAA access. No new PUBLIC/anon/authenticated access is granted. Existing RLS, audit SQL and real-upload switch remain unchanged.

Undo restores the current-version helper baseline and revokes new access, preserving legal acceptance evidence. It is intentionally not destructive exact schema rollback once signed records exist. Exact empty-object removal requires separate approval and a fresh capture. Re-capture definitions, owners and grants immediately before applying; take a fresh backup under the standing rules.

### Full proposed SQL
```sql
-- REVIEW ONLY: do not apply. Additive companion keeps new signature fields
-- private without changing existing baa_agreements SELECT grants or RLS.
CREATE TABLE public.baa_acceptance_details (
  agreement_id uuid PRIMARY KEY REFERENCES public.baa_agreements(id) ON DELETE RESTRICT,
  text_sha256 text NOT NULL CHECK (text_sha256 ~ '^[a-f0-9]{64}$'),
  client_entity_name text NOT NULL CHECK (length(btrim(client_entity_name)) BETWEEN 1 AND 300),
  client_address text NOT NULL CHECK (length(btrim(client_address)) BETWEEN 1 AND 1000),
  client_npi_tin text NOT NULL CHECK (client_npi_tin ~ '^[0-9]{9,10}$'),
  client_signature text NOT NULL CHECK (length(client_signature) BETWEEN 4 AND 304),
  signer_email text NOT NULL CHECK (length(signer_email) BETWEEN 3 AND 320),
  authority_confirmed boolean NOT NULL CHECK (authority_confirmed),
  pdf_sha256 text CHECK (pdf_sha256 ~ '^[a-f0-9]{64}$')
);
REVOKE ALL ON public.baa_acceptance_details FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.baa_acceptance_details TO service_role;
ALTER TABLE public.baa_acceptance_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY baa_acceptance_details_service ON public.baa_acceptance_details
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE FUNCTION public.baa_acceptance_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.baa_version = '2026-11-10' THEN
    IF NEW.signed_at IS NULL OR NEW.signed_ip IS NULL OR
       NOT EXISTS (SELECT 1 FROM public.baa_acceptance_details d
         WHERE d.agreement_id = NEW.id
           AND d.client_signature = '/s/ ' || NEW.signer_name) THEN
      RAISE EXCEPTION 'BAA_ACCEPTANCE_INCOMPLETE' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.baa_acceptance_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_acceptance_guard() TO service_role;
CREATE CONSTRAINT TRIGGER baa_acceptance_complete
  AFTER INSERT OR UPDATE ON public.baa_agreements
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION public.baa_acceptance_guard();

-- Called only by the authenticated signing handler AFTER live session,
-- practice-owner/tenant, account-email, version/hash and trusted-IP checks.
CREATE FUNCTION public.baa_accept_v20261110(
  p_org uuid, p_actor uuid, p_entity text, p_address text, p_npi_tin text,
  p_signer text, p_title text, p_email text, p_hash text, p_ip inet, p_agree boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF p_agree IS DISTINCT FROM true OR p_ip IS NULL OR
     coalesce(length(btrim(p_entity)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_address)),0) NOT BETWEEN 1 AND 1000 OR
     coalesce(length(btrim(p_signer)),0) NOT BETWEEN 1 AND 300 OR
     coalesce(length(btrim(p_title)),0) NOT BETWEEN 1 AND 200 OR
     coalesce(p_npi_tin,'') !~ '^[0-9]{9,10}$' OR
     coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' OR
     coalesce(length(p_email),0) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'BAA_INVALID_ACCEPTANCE' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles
      WHERE id = p_actor AND org_id = p_org AND role = 'practice_owner'
        AND deactivated_at IS NULL) OR
     NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_actor AND email = p_email)
  THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  -- Row lock prevents duplicate acceptance across simultaneous requests.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BAA_ORG_NOT_FOUND'; END IF;
  IF EXISTS (SELECT 1 FROM public.baa_agreements
      WHERE org_id = p_org AND baa_version = '2026-11-10') THEN
    RAISE EXCEPTION 'BAA_ALREADY_ACCEPTED';
  END IF;
  INSERT INTO public.baa_agreements
    (org_id,baa_version,signer_id,signer_name,signer_title,signed_ip,signed_at)
  VALUES (p_org,'2026-11-10',p_actor,btrim(p_signer),btrim(p_title),p_ip,clock_timestamp())
  RETURNING id INTO v_id;
  INSERT INTO public.baa_acceptance_details
    (agreement_id,text_sha256,client_entity_name,client_address,client_npi_tin,
     client_signature,signer_email,authority_confirmed)
  VALUES (v_id,p_hash,btrim(p_entity),btrim(p_address),p_npi_tin,
          '/s/ ' || btrim(p_signer),p_email,true);
  UPDATE public.organizations SET lead_status = 'baa_signed' WHERE id = p_org;
  INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id,ip)
  VALUES(p_actor,p_org,'sign_baa','baa_agreements',v_id,p_ip);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  TO service_role;

CREATE OR REPLACE FUNCTION public.has_signed_baa() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.baa_agreements a
    WHERE a.org_id = public.my_org_id() AND a.baa_version = '2026-11-10'
      AND a.signed_at IS NOT NULL AND a.signed_ip IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.baa_acceptance_details d
                  WHERE d.agreement_id = a.id));
$$;
-- Existing helper owner/grants preserved: postgres, authenticated, service_role.

-- Backstop for connector/service insertion paths that bypass has_signed_baa().
CREATE FUNCTION public.baa_current_upload_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.baa_agreements a
      JOIN public.baa_acceptance_details d ON d.agreement_id = a.id
      WHERE a.org_id = NEW.org_id AND a.baa_version = '2026-11-10'
        AND a.signed_at IS NOT NULL AND a.signed_ip IS NOT NULL) THEN
    RAISE EXCEPTION 'BAA_CURRENT_VERSION_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.baa_current_upload_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.baa_current_upload_guard() TO service_role;
CREATE TRIGGER files_baa_current BEFORE INSERT ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.baa_current_upload_guard();

-- Existing email_on_baa remains nonblocking. App email worker must attach
-- the immutable PDF for data.agreement_id and defer delivery until stored.
-- No real-upload switch changes. No historical acceptance updates.```

### Full undo SQL
```sql
-- REVIEW ONLY. Disable new signing UI/handler first. Keep signed records/PDFs.
-- Refresh exact owner/grant/function captures immediately before application.
DROP TRIGGER files_baa_current ON public.files;
DROP TRIGGER baa_acceptance_complete ON public.baa_agreements;
CREATE OR REPLACE FUNCTION public.has_signed_baa() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM baa_agreements WHERE org_id = public.my_org_id());
$$;
ALTER FUNCTION public.has_signed_baa() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.has_signed_baa() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.has_signed_baa() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_acceptance_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.baa_current_upload_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.baa_acceptance_details FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE public.baa_acceptance_details IS
  'DEPRECATED after BAA rollback; preserve acceptance evidence and signed PDFs; app access revoked.';
-- Data-preserving rollback, NOT exact schema removal. New helper objects stay inert.
-- Only if the details table is empty and exact removal is separately approved:
-- DROP FUNCTION public.baa_accept_v20261110(uuid,uuid,text,text,text,text,text,text,text,inet,boolean);
-- DROP FUNCTION public.baa_acceptance_guard();
-- DROP FUNCTION public.baa_current_upload_guard();
-- DROP TABLE public.baa_acceptance_details;```

## Not yet verified
Executable SQL tests, trusted-IP provenance and the synthetic signing/PDF/email flow remain unverified. Canonical transcription/hash is verified offline. The SQL uses fixed service-only entrypoints with handler authorization, not anonymous/public signing. No agreement change establishes vendor encryption, insurance or BAA coverage by itself. Paired migration/screen rollout awaits the backup line.

## November 12 review amendment
The canonical proposal SQL is docs/reviews/2026-11-11-baa/proposed.sql; its Nov12 funnel, normalized-NPI/TIN and legacy-signing amendments supersede the SQL copy above. The undo must include a fresh exact sign_baa capture before application. Eight-page comparison is in canonical-comparison-2026-11-12.md alongside it: legal prose matches except the four approved bracket removals; signature-table cells are preserved. Canonical module is prepared but not wired into signing or downloads. No database application until the backup line.
