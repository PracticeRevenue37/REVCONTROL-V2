-- Extend the retirement watch to gateway models (Audit Guide, appeal letters), which have no prompt_versions row.
-- Gateway model in use comes from engine_settings 'ai.gateway_models' ({"model":"tasks"}), default must match GATEWAY_MODEL in ai-models.ts.
CREATE OR REPLACE FUNCTION public.ai_model_retirements()
 RETURNS TABLE(model text, retire_on date, tasks text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  with dates as (
    select key as model, value::date as retire_on
    from jsonb_each_text(coalesce((select value from engine_settings where key = 'ai.model_retirements'),
                                  '{"claude-sonnet-4-5":"2026-11-30","claude-sonnet-5":"2027-06-30"}'::jsonb))
  ), uses as (
    select p.model, case p.task when 'narrative' then 'report summary' when 'chart_review' then 'chart review' else p.task end as task
      from prompt_versions p where p.is_active
    union all
    select key, value from jsonb_each_text(coalesce((select value from engine_settings where key = 'ai.gateway_models'),
                                                    '{"claude-sonnet-5":"Audit Guide, appeal letters"}'::jsonb))
  )
  select d.model, d.retire_on, string_agg(distinct u.task, ', ')
  from dates d join uses u on u.model = d.model
  group by d.model, d.retire_on
$function$;
REVOKE ALL ON FUNCTION public.ai_model_retirements() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_model_retirements() TO service_role;