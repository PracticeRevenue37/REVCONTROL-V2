# 0186 v2: application stopped safely

The exact reviewed migration was attempted once after your backup/go. Its mandatory compatibility probe created a synthetic real-classified practice on the Free plan, then tried to insert an appeal. The existing quota guard correctly refused that insert: Free allows zero appeal letters per month. The migration transaction rolled back completely; the undo was not run.

Read-only verification confirmed:
- New review table, BAA roster function, evidence column and master switch are absent.
- No compatibility practice or migration audit entry remains.
- All four guarded original function hashes still match the reviewed baseline.
- Real uploads remain OFF.

## Proposed correction — not applied

Keep the synthetic fixture Free for the denial check and original BAA acceptance check. Change its plan only around the appeal compatibility probe, inside the existing rollback subtransaction:

Immediately before the synthetic `INSERT INTO public.appeals`:

```sql
   UPDATE public.organizations SET plan='complete' WHERE id=v_real_org;
```

Immediately before `v_agreement:=public.baa_accept_v20261130(...)`:

```sql
   UPDATE public.organizations SET plan='free' WHERE id=v_real_org;
```

Everything else stays unchanged. No real organization's plan or quota changes, no trigger is disabled, and no access rule is bypassed. Both updates and all compatibility rows roll back with the existing probe. This correction needs your approval because it differs from the exact reviewed v2.

## Current status

The eight code changes and full acceptance tests have not been run: application failed first, and the standing stop-on-failure rule applies. The full role matrix also needs a properly provisioned disposable database; it will not be run against the shared live database as a fallback. Nothing has been published. No Preview acceptance is requested yet, because the new functionality is not installed.