# Two live examples

## public.claims / security_session_max

Before:
```sql
ALTER POLICY "security_session_max" ON "public"."claims"
  USING (security_session_valid())
  WITH CHECK (security_session_valid());
```
After:
```sql
ALTER POLICY "security_session_max" ON "public"."claims"
  USING ((select public.security_session_valid()))
  WITH CHECK ((select public.security_session_valid()));
```

## public.feature_flags / flags_admin_read

Before:
```sql
ALTER POLICY "flags_admin_read" ON "public"."feature_flags"
  USING ((security_session_valid() AND is_admin() AND internal_aal_ok()));
```
After:
```sql
ALTER POLICY "flags_admin_read" ON "public"."feature_flags"
  USING (((select public.security_session_valid()) AND is_admin() AND internal_aal_ok()));
```
