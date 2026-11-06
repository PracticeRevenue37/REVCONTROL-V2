-- Repeat free audit detection: business-identity fingerprints (keyed hashes only), admin review hold. Engine SQL and audit math unchanged.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.match_hash_key (id boolean primary key default true check (id), k text not null);
insert into private.match_hash_key (k) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict do nothing;
revoke all on private.match_hash_key from public, anon, authenticated;

alter table public.audit_runs add column if not exists repeat_review_held_at timestamptz;

create table public.free_audit_fingerprints (
  id bigserial primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  run_id uuid not null references public.audit_runs(id) on delete cascade,
  kind text not null check (kind in ('group_npi','tax_name','provider_npi','claim_hash')),
  value_hash text not null,
  created_at timestamptz not null default now(),
  unique (run_id, kind, value_hash)
);
create index free_audit_fingerprints_lookup on public.free_audit_fingerprints (kind, value_hash, created_at);
grant select on public.free_audit_fingerprints to authenticated;
grant all on public.free_audit_fingerprints to service_role;
grant usage, select on sequence public.free_audit_fingerprints_id_seq to service_role;
alter table public.free_audit_fingerprints enable row level security;
create policy "Admins read fingerprints" on public.free_audit_fingerprints for select to authenticated using (public.is_admin());

create table public.free_audit_reviews (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references public.audit_runs(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  matched_org_ids uuid[] not null default '{}',
  rules jsonb not null default '{}',
  signals jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid,
  decided_at timestamptz,
  reason text,
  created_at timestamptz not null default now()
);
grant select on public.free_audit_reviews to authenticated;
grant all on public.free_audit_reviews to service_role;
alter table public.free_audit_reviews enable row level security;
create policy "Admins read repeat reviews" on public.free_audit_reviews for select to authenticated using (public.is_admin());

create or replace function public.match_hash(p text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select encode(extensions.hmac(p, (select k from private.match_hash_key), 'sha256'), 'hex')
$$;
revoke all on function public.match_hash(text) from public, anon, authenticated;

create or replace function public.normalize_practice_name(p text) returns text
language sql immutable set search_path = public as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9 ]', ' ', 'g'),
         '\m(llc|pllc|pc|pa|md|inc|ltd|the)\M', ' ', 'g'), '\s+', ' ', 'g'))
$$;

-- Fingerprint values for one practice: business identity + provider NPIs + claim-line hashes (no patient fields).
create or replace function public.free_audit_fingerprint_values(p_org uuid)
returns table(kind text, value_hash text)
language sql stable security definer set search_path = public as $$
  select 'group_npi', public.match_hash('npi:' || regexp_replace(o.group_npi, '\D', '', 'g'))
    from organizations o where o.id = p_org and length(regexp_replace(coalesce(o.group_npi, ''), '\D', '', 'g')) = 10
  union
  select 'tax_name', public.match_hash('tax:' || o.tax_id_last4 || '|' || public.normalize_practice_name(o.name))
    from organizations o where o.id = p_org and o.tax_id_last4 ~ '^\d{4}$' and public.normalize_practice_name(o.name) <> ''
  union
  select 'provider_npi', public.match_hash('npi:' || p.npi)
    from providers p where p.org_id = p_org and p.npi ~ '^\d{10}$' and exists (select 1 from claims c where c.provider_id = p.id)
  union
  select 'claim_hash', public.match_hash('claim:' || c.dos || '|' || cl.cpt || '|' || round(cl.charge, 2) || '|' || coalesce(c.claim_number, ''))
    from claim_lines cl join claims c on c.id = cl.claim_id where cl.org_id = p_org and c.org_id = p_org and c.dos is not null and cl.cpt is not null
$$;
revoke all on function public.free_audit_fingerprint_values(uuid) from public, anon, authenticated;

-- Stores this run's fingerprints and, if a hard rule matches another practice's free audit (12 months), records a pending review.
-- Signals (email domain, phone, consent IP within 30 days) are recorded for admins but never cause a hold.
create or replace function public.check_repeat_free_audit(p_org uuid, p_run uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare o organizations; v_rules jsonb := '{}'; v_matched uuid[] := '{}'; v_total int; v_hit int; m record; v_sig jsonb; v_dom text;
  free_domains text[] := array['gmail.com','googlemail.com','outlook.com','hotmail.com','live.com','yahoo.com','icloud.com','me.com','aol.com','proton.me','protonmail.com','msn.com'];
begin
  select * into o from organizations where id = p_org;
  if o.plan is distinct from 'free' or o.is_test or o.is_internal then return false; end if;
  create temporary table if not exists _fp(kind text, value_hash text) on commit drop;
  delete from _fp;
  delete from free_audit_fingerprints where created_at < now() - interval '12 months';  -- 12-month retention
  insert into _fp select * from public.free_audit_fingerprint_values(p_org);
  insert into free_audit_fingerprints (org_id, run_id, kind, value_hash) select p_org, p_run, kind, value_hash from _fp on conflict do nothing;

  for m in
    select f.org_id, f.kind, count(distinct f.value_hash) n
      from free_audit_fingerprints f join _fp t on t.kind = f.kind and t.value_hash = f.value_hash
     where f.org_id <> p_org and f.created_at > now() - interval '12 months'
     group by f.org_id, f.kind
  loop
    if m.kind in ('group_npi','tax_name') then
      v_rules := v_rules || jsonb_build_object(m.kind, true); v_matched := v_matched || m.org_id;
    elsif m.kind = 'provider_npi' then
      select count(*) into v_total from _fp where kind = 'provider_npi';
      if m.n >= greatest(2, ceil(v_total / 2.0)) then
        v_rules := v_rules || jsonb_build_object('provider_npi', jsonb_build_object('matched', m.n, 'of', v_total)); v_matched := v_matched || m.org_id;
      end if;
    elsif m.kind = 'claim_hash' and m.n >= 10 then
      v_rules := v_rules || jsonb_build_object('claim_hash', jsonb_build_object('matched', greatest(m.n, coalesce((v_rules->'claim_hash'->>'matched')::int, 0))));
      v_matched := v_matched || m.org_id;
    end if;
  end loop;
  if cardinality(v_matched) = 0 then return false; end if;
  select array_agg(distinct x) into v_matched from unnest(v_matched) x;

  v_dom := lower(split_part(public.owner_email(p_org), '@', 2));
  select jsonb_build_object(
    'email_domain', coalesce((select jsonb_agg(distinct x.name) from organizations x where x.id <> p_org and x.created_at > now() - interval '30 days'
                      and v_dom <> '' and not v_dom = any(free_domains) and lower(split_part(public.owner_email(x.id), '@', 2)) = v_dom), '[]'),
    'phone', coalesce((select jsonb_agg(distinct x.name) from organizations x join profiles px on px.org_id = x.id
                      where x.id <> p_org and x.created_at > now() - interval '30 days' and length(regexp_replace(coalesce(px.phone, ''), '\D', '', 'g')) >= 10
                        and regexp_replace(px.phone, '\D', '', 'g') in (select regexp_replace(pp.phone, '\D', '', 'g') from profiles pp where pp.org_id = p_org)), '[]'),
    'ip', coalesce((select jsonb_agg(distinct x.name) from organizations x where x.id <> p_org and x.created_at > now() - interval '30 days'
                      and o.contact_consent_ip is not null and x.contact_consent_ip = o.contact_consent_ip), '[]'))
  into v_sig;

  insert into free_audit_reviews (run_id, org_id, matched_org_ids, rules, signals) values (p_run, p_org, v_matched, v_rules, v_sig)
    on conflict (run_id) do nothing;
  return true;
end $$;
revoke all on function public.check_repeat_free_audit(uuid, uuid) from public, anon, authenticated;

create or replace function public.start_audit()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.my_org_id(); v_run uuid; v_start date; v_end date; v_missing text[]; v_known numeric;
  v_engines text[] := array['denials','ar','ncci','underpayment','em_distribution','modifiers','icd10',
                            'hygiene','specialty','exclusion','enrollment','workflow'];
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can run the audit';
  end if;
  if not public.has_signed_baa() then raise exception 'Please sign the BAA first'; end if;
  if exists (select 1 from audit_runs where org_id = v_org and tier = 1 and status in ('queued','running','scoring')) then
    raise exception 'An audit is already running. Please wait for it to finish.';
  end if;
  if exists (select 1 from free_audit_reviews where org_id = v_org and status = 'pending') then
    raise exception 'Your audit is being reviewed by our team. We''ll email you shortly.';
  end if;
  select array_agg(i->>'label') into v_missing from jsonb_array_elements(public.upload_checklist()) i
   where (i->>'required')::boolean and not (i->>'done')::boolean;
  if v_missing is not null then
    raise exception 'Please upload and process these reports first: %', array_to_string(v_missing, '; ');
  end if;
  select min(dos), max(dos) into v_start, v_end from claims where org_id = v_org;
  select 100.0 * coalesce(sum(cl.charge) filter (where py.payer_type is not null and py.payer_type <> 'other'), 0)
         / nullif(sum(cl.charge), 0) into v_known
  from claim_lines cl join claims c on c.id = cl.claim_id left join payers py on py.id = c.payer_id where cl.org_id = v_org;
  if coalesce(v_known, 0) < 95 then
    raise exception 'Payer type is known for only % percent of claim dollars (need 95 percent). Please set payer types in Settings > Payers.', round(coalesce(v_known, 0), 1);
  end if;
  insert into audit_runs (org_id, tier, status, period_start, period_end, totals)
  values (v_org, 1, 'queued', v_start, v_end,
          jsonb_build_object('data_warning', case when v_end - v_start + 1 < 90
            then 'Less than 90 days of data: results are less reliable.' end))
  returning id into v_run;
  insert into engine_jobs (run_id, org_id, engine) select v_run, v_org, unnest(v_engines);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'start_audit', 'audit_runs', v_run);
  -- Repeat free audit hold: draft is never picked up by the queue or missing-queue recovery.
  if public.feature_enabled('repeat_free_audit_check', v_org) and public.check_repeat_free_audit(v_org, v_run) then
    update audit_runs set status = 'draft', repeat_review_held_at = now() where id = v_run;
    insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'repeat_free_audit_held', 'audit_runs', v_run);
  end if;
  return v_run;
end $function$;

create or replace function public.admin_repeat_audit_reviews() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'run_id', r.run_id, 'org_id', r.org_id, 'org_name', o.name, 'status', r.status, 'rules', r.rules, 'signals', r.signals,
      'matched', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name)), '[]') from organizations x where x.id = any(r.matched_org_ids)),
      'created_at', r.created_at, 'decided_at', r.decided_at, 'reason', r.reason) order by r.status <> 'pending', r.created_at desc)
    from free_audit_reviews r join organizations o on o.id = r.org_id where r.status = 'pending' or r.decided_at > now() - interval '90 days'), '[]');
end $$;
revoke all on function public.admin_repeat_audit_reviews() from public, anon;
grant execute on function public.admin_repeat_audit_reviews() to authenticated;

create or replace function public.admin_decide_repeat_audit(p_review uuid, p_approve boolean, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r free_audit_reviews;
begin
  perform public.security_require_step_up();
  perform public.require_admin();
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Please record a reason'; end if;
  select * into r from free_audit_reviews where id = p_review for update;
  if r.id is null then raise exception 'Review not found'; end if;
  if r.status <> 'pending' then raise exception 'This review was already decided'; end if;
  update free_audit_reviews set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(), reason = btrim(p_reason) where id = r.id;
  if p_approve then
    if exists (select 1 from audit_runs where org_id = r.org_id and tier = 1 and status in ('queued','running','scoring')) then
      raise exception 'Another audit is already running for this practice';
    end if;
    update audit_runs set status = 'queued' where id = r.run_id and status = 'draft';
    perform public.enqueue_audit_run(r.run_id);
    perform public.audit_wake_worker();
  else
    update audit_runs set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = 'duplicate free audit'
     where id = r.run_id and status = 'draft';
    perform public.queue_email(r.org_id, 'repeat_audit_declined', '{}'::jsonb, 'repeat_audit_declined:' || r.run_id);
  end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), r.org_id, case when p_approve then 'repeat_free_audit_approved' else 'repeat_free_audit_rejected' end, 'audit_runs', r.run_id);
  return jsonb_build_object('run_id', r.run_id, 'status', case when p_approve then 'approved' else 'rejected' end);
end $$;
revoke all on function public.admin_decide_repeat_audit(uuid, boolean, text) from public, anon;
grant execute on function public.admin_decide_repeat_audit(uuid, boolean, text) to authenticated;