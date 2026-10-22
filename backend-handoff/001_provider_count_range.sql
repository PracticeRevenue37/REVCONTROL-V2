-- Item 10: store the provider range chosen at sign-up as text; migrate old integer values.
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS provider_count_range text
  CHECK (provider_count_range IS NULL OR provider_count_range IN ('1','2-5','6-10','11-20','20+'));
UPDATE public.organizations SET provider_count_range = CASE
  WHEN provider_count IS NULL THEN NULL WHEN provider_count <= 1 THEN '1' WHEN provider_count <= 5 THEN '2-5'
  WHEN provider_count <= 10 THEN '6-10' WHEN provider_count < 20 THEN '11-20' ELSE '20+' END
WHERE provider_count_range IS NULL;
COMMENT ON COLUMN public.organizations.provider_count IS 'DEPRECATED: replaced by provider_count_range';
-- Then update handle_new_signup(): read NEW.raw_user_meta_data->>'provider_count_range' into provider_count_range
-- (the sign-up form already sends this field). Adjust the option list above to match PROVIDER_COUNTS in src/lib/constants.ts.
