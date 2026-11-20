# Task 4 — current job alert kinds, verified read-only

Live admin_alerts_for_job contains all nine kinds below. The saved v2 initially kept only three and depended on newly recorded transition times for replacements. That could drop a currently visible historical reference/CRM/QA/standing item. The review-only correction now keeps ALL nine baseline entries and adds v2 summaries; none are dropped. Existing Admin queue_missing, queue_recovered and upload_timeout also remain.

| Current kind | After corrected v2 |
|---|---|
| failed_run | Kept unchanged |
| reference_refresh | Kept; reference_reload_failed summary is additive |
| reference_overdue | Kept; v2 reference_overdue summary is additive |
| crm_failures | Kept; crm_sync_failed summary is additive |
| exclusion_review | Kept; v2 exclusion_review and new_exclusion_match are additive |
| qa_backlog | Kept; qa_overdue summary is additive |
| deletion_request | Kept; v2 deletion_request summary is additive |
| staff_mfa_removal_blocked | Kept unchanged |
| ai_model_retiring | Kept unchanged |

Only changed SQL portion:
```sql
coalesce((SELECT jsonb_agg(x)
 FROM jsonb_array_elements(public.admin_alerts_for_job()) x
 WHERE x->>'kind' IN ('failed_run','reference_refresh','reference_overdue','crm_failures',
   'exclusion_review','qa_backlog','deletion_request','staff_mfa_removal_blocked','ai_model_retiring')),'[]'::jsonb)
```

Nothing applied. This conservative fix may temporarily show both legacy notices and count summaries, instead of suppressing unproven equivalents. No email caps or live alert behavior were changed; historical daily-cap drift is not silently fixed by this task.