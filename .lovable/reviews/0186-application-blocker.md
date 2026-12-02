# 0186 v2: application stopped safely

The exact reviewed migration was attempted once after your backup/go. Its mandatory compatibility probe created a synthetic real-classified practice on the Free plan, then tried to insert an appeal. The existing quota guard correctly refused that insert: Free allows zero appeal letters per month. The migration transaction rolled back completely; the undo was not run.

Read-only verification confirmed:
- New review table, BAA roster function, evidence column and master switch are absent.
- No compatibility practice or migration audit entry remains.
- All four guarded original function hashes still match the reviewed baseline.
- Real uploads remain OFF.

## Approved correction — single retry failed

Keep the synthetic fixture Free for the denial check and original BAA acceptance check. Change its plan only around the appeal compatibility probe, inside the existing rollback subtransaction:

Immediately before the synthetic `INSERT INTO public.appeals`:

```sql
   UPDATE public.organizations SET plan='complete' WHERE id=v_real_org;
```

Immediately before `v_agreement:=public.baa_accept_v20261130(...)`:

```sql
   UPDATE public.organizations SET plan='free' WHERE id=v_real_org;
```

Fiza approved exactly these two additions on 2 December at 09:49 UTC. Removing them reproduces the reviewed proposal byte-for-byte. The retry was made once, without the undo or transaction-control statements (the migration tool owns the transaction).

The first approved update failed with **42501**: `guard_org_plan` requires an admin to change a plan. The migration transaction rolled back completely. No guard was disabled or bypassed, and no second retry was made.

Read-only postcheck again confirmed: review table, roster RPC, evidence column and master flag absent; zero fixture organizations and migration audit entries; all four original function MD5s unchanged; uploads OFF.

### Exact diff

```diff
@@ -778,6 +778,7 @@
    VALUES(v_line,v_real_org,v_claim,'99213',100,1);
    INSERT INTO public.denials(id,org_id,claim_line_id,category,denied_amount)
    VALUES(v_denial,v_real_org,v_line,'other',20);
+   UPDATE public.organizations SET plan='complete' WHERE id=v_real_org;
    INSERT INTO public.appeals(id,org_id,denial_id,letter_category,letter_text)
    VALUES(v_appeal,v_real_org,v_denial,'coding',repeat('Synthetic letter before review. ',10));

@@ -799,6 +800,7 @@
       OR (v_before-'letter_text') IS DISTINCT FROM (v_after-'letter_text')
    THEN RAISE EXCEPTION '0186_REAL_STYLE_APPEAL_UPDATE_CHANGED'; END IF;

+   UPDATE public.organizations SET plan='free' WHERE id=v_real_org;
    v_agreement:=public.baa_accept_v20261130(v_real_org,v_actor,
      'SAMPLE-TEST compatibility practice','Synthetic address','1290554124',
      'Synthetic Signer','Authorized representative',v_email,
```

## 09:57 conditional correction — applied successfully

Read-only inspection confirmed `organizations_guard_plan` is BEFORE UPDATE only, the Complete appeal limit is explicitly JSON-null (unlimited), and `baa_accept_v20261130` contains no plan dependency. The legacy BAA completeness trigger also has no plan dependency. No plan restore is needed.

The prior two added UPDATE lines were removed. The only difference from the original reviewed v2 is:

```diff
    INSERT INTO public.organizations(id,name,is_test,is_internal,plan)
-   VALUES(v_real_org,'SAMPLE-TEST 0186 real-classified compatibility',false,false,'free');
+   VALUES(v_real_org,'SAMPLE-TEST 0186 real-classified compatibility',false,false,'complete');
```

All remaining bytes matched the original reviewed v2. One retry succeeded as `drizzle/migrations/0187_eight_test_workflows_0186_v2.sql`, mirrored byte-identically under `supabase-source/migrations/`. The applied SQL also matched the approved apply block exactly (excluding transaction controls, postchecks and commented undo). No guard/trigger was bypassed or disabled; undo was not run.

Postcheck: uploads OFF; new table has RLS/FORCE RLS, anon no access, authenticated SELECT only and service ALL; private helper/roster execution remains service-only; flags enabled with rollout0/eight Test entries and Test-only source gates; original BAA hash unchanged; zero compatibility organizations left; migration audit #8620; 4,241 audit entries with zero broken chain links. A read-tool attempt to execute the private helper was correctly denied and was not bypassed; application-time ACL/gate probes passed before commit.

Existing offline suite: 222 files passed; 1,643 tests passed, 14 skipped, zero failed. Az golden: 9 passed; single-source golden: 3 passed. Preview build OK.

## Current status

Database application is complete. The eight app code changes and their signed-in acceptance remain outstanding; the existing suite is not proof of unbuilt functionality. New Test BAA signing must wait for roster-aware code. Full role matrix remains blocked by the absent disposable TEST_DATABASE_URL; no shared-live fallback. Nothing published.