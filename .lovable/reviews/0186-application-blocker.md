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

## Current status

The eight code changes and full acceptance tests have not been run: application failed first, and the standing stop-on-failure rule applies. The full role matrix also needs a properly provisioned disposable database; it will not be run against the shared live database as a fallback. Nothing has been published. No Preview acceptance is requested yet, because the new functionality is not installed.