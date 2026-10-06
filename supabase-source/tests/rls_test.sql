-- RLS data-access tests (PRD 16.3). STAGING / LOCAL DATABASE ONLY.
-- Plain SQL, no pgTAP needed. Everything runs inside one transaction and is ROLLED BACK at the end,
-- so no test users or rows are left behind. It inserts test users into auth.users, so never run it on production.
--
-- Run:  psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase-source/tests/rls_test.sql
-- Pass: the script ends with "RLS TESTS PASSED". Any failure stops with "FAIL: <what leaked>".
--
-- Users: owner A (practice_owner, org A), owner B (practice_owner, org B),
--        coder (assigned to org A only), sales (assigned to org A), admin. Internal users are tested at aal2.

begin;

-- ---------------------------------------------------------------- fixtures (as the database owner)
create temp table t_ids (k text primary key, id uuid) on commit drop;
insert into t_ids values
  ('org_a', 'aaaaaaaa-0000-4000-8000-000000000001'), ('org_b', 'bbbbbbbb-0000-4000-8000-000000000001'),
  ('owner_a', 'aaaaaaaa-0000-4000-8000-0000000000a1'), ('owner_b', 'bbbbbbbb-0000-4000-8000-0000000000b1'),
  ('coder', 'cccccccc-0000-4000-8000-0000000000c1'), ('sales', 'dddddddd-0000-4000-8000-0000000000d1'),
  ('admin', 'eeeeeeee-0000-4000-8000-0000000000e1'), ('internal', '00000000-0000-0000-0000-000000000001');
grant select on t_ids to authenticated, anon;

insert into organizations (id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'RLS Test Practice A'), ('bbbbbbbb-0000-4000-8000-000000000001', 'RLS Test Practice B')
  on conflict (id) do nothing;
insert into organizations (id, name, is_internal) values ('00000000-0000-0000-0000-000000000001', 'Internal', true) on conflict (id) do nothing;

-- auth users (the signup trigger may create its own org/profile; profiles are corrected right after)
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', k || '@rls-test.invalid', '', now(),
       jsonb_build_object('full_name', 'RLS ' || k, 'practice_name', 'RLS signup ' || k), now(), now()
from t_ids where k in ('owner_a','owner_b','coder','sales','admin');

insert into profiles (id, org_id, full_name, role)
select u.id, case u.k when 'owner_a' then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid when 'owner_b' then 'bbbbbbbb-0000-4000-8000-000000000001'::uuid
                      else '00000000-0000-0000-0000-000000000001'::uuid end,
       'RLS ' || u.k,
       (case u.k when 'owner_a' then 'practice_owner' when 'owner_b' then 'practice_owner' else u.k end)::app_role
from t_ids u where u.k in ('owner_a','owner_b','coder','sales','admin')
on conflict (id) do update set org_id = excluded.org_id, role = excluded.role;

insert into org_assignments (user_id, org_id, assignment) values
  ('cccccccc-0000-4000-8000-0000000000c1', 'aaaaaaaa-0000-4000-8000-000000000001', 'coder'),
  ('dddddddd-0000-4000-8000-0000000000d1', 'aaaaaaaa-0000-4000-8000-000000000001', 'sales');

-- one row of every sensitive table in each practice org
do $$
declare o uuid; f uuid; c uuid; l uuid; r uuid; e uuid;
begin
  foreach o in array array['aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000001']::uuid[] loop
    insert into files (org_id, storage_path, original_name, status) values (o, o || '/rls.csv', 'rls.csv', 'parsed') returning id into f;
    insert into claims (org_id, source_file_id, claim_number, dos, patient_hash) values (o, f, 'RLS1', '2026-01-02', 'rls-hash') returning id into c;
    insert into claim_lines (claim_id, org_id, line_no, cpt) values (c, o, 1, '99213') returning id into l;
    insert into remits (org_id, claim_line_id, source_file_id, paid) values (o, l, f, 10);
    insert into audit_runs (org_id, tier, status) values (o, 2, 'qa_pending') returning id into r;
    insert into sample_encounters (run_id, org_id, claim_id) values (r, o, c) returning id into e;
    insert into chart_notes (sample_encounter_id, org_id) values (e, o);
    insert into findings (run_id, org_id, engine, category, title, direction, severity) values (r, o, 'denials', 'rls', 'RLS finding', 'info', 'low');
    insert into reports (run_id, org_id, version, payload, published_at) values (r, o, 1, '{}'::jsonb, now());
  end loop;
end $$;

-- ---------------------------------------------------------------- helpers
-- Counts rows of a table in one org as the CURRENT role; "no permission" counts as 0 rows.
create function pg_temp.rows_in(p_table text, p_org uuid) returns bigint language plpgsql as $$
declare n bigint; col text := case when p_table = 'organizations' then 'id' else 'org_id' end;
begin
  execute format('select count(*) from public.%I where %I = $1', p_table, col) into n using p_org;
  return n;
exception when insufficient_privilege then return 0;
end $$;
create function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin if not p_ok then raise exception 'FAIL: %', p_what; end if; end $$;
grant usage on schema pg_temp to authenticated, anon;

create function pg_temp.act_as(p_user uuid, p_role text default 'authenticated') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when p_user is null then '{"role":"anon"}'
    else json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
end $$;

-- ---------------------------------------------------------------- 1. practice user cannot read another org
select pg_temp.act_as('aaaaaaaa-0000-4000-8000-0000000000a1');
set local role authenticated;
select pg_temp.expect(pg_temp.rows_in('organizations', 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'owner A cannot see own org (fixture problem)');
select pg_temp.expect(pg_temp.rows_in(t, 'bbbbbbbb-0000-4000-8000-000000000001') = 0, 'owner A can read org B ' || t)
  from unnest(array['organizations','files','claim_lines','claims','findings','reports','chart_notes','remits','sample_encounters']) t;
reset role;

select pg_temp.act_as('bbbbbbbb-0000-4000-8000-0000000000b1');
set local role authenticated;
select pg_temp.expect(pg_temp.rows_in(t, 'aaaaaaaa-0000-4000-8000-000000000001') = 0, 'owner B can read org A ' || t)
  from unnest(array['organizations','files','claim_lines','claims','findings','reports','chart_notes','remits','sample_encounters']) t;
reset role;

-- ---------------------------------------------------------------- 2. sales cannot read PHI
select pg_temp.act_as('dddddddd-0000-4000-8000-0000000000d1');
set local role authenticated;
select pg_temp.expect(pg_temp.rows_in('organizations', 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'sales cannot see its assigned org (should see lead record)');
select pg_temp.expect(pg_temp.rows_in('reports', 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'sales cannot see the report summary of its assigned org');
select pg_temp.expect(pg_temp.rows_in(t, 'aaaaaaaa-0000-4000-8000-000000000001') = 0, 'sales can read PHI table ' || t)
  from unnest(array['claim_lines','claims','remits','chart_notes','files','findings']) t;
reset role;

-- ---------------------------------------------------------------- 3. coder reads only assigned orgs' encounters
select pg_temp.act_as('cccccccc-0000-4000-8000-0000000000c1');
set local role authenticated;
select pg_temp.expect(pg_temp.rows_in('sample_encounters', 'aaaaaaaa-0000-4000-8000-000000000001') = 1, 'coder cannot read assigned org A encounters');
select pg_temp.expect(pg_temp.rows_in(t, 'bbbbbbbb-0000-4000-8000-000000000001') = 0, 'coder can read unassigned org B ' || t)
  from unnest(array['sample_encounters','chart_notes','claim_lines','organizations','reports']) t;
reset role;

-- ---------------------------------------------------------------- 4. anonymous user reads nothing
select pg_temp.act_as(null);
set local role anon;
select pg_temp.expect(pg_temp.rows_in(t, o) = 0, 'anonymous can read ' || t)
  from unnest(array['organizations','files','claim_lines','claims','findings','reports','chart_notes','remits','sample_encounters','profiles']) t
  cross join unnest(array['aaaaaaaa-0000-4000-8000-000000000001','bbbbbbbb-0000-4000-8000-000000000001']::uuid[]) o
  where t <> 'profiles';
reset role;

-- ---------------------------------------------------------------- admin sanity: sees both orgs
select pg_temp.act_as('eeeeeeee-0000-4000-8000-0000000000e1');
set local role authenticated;
select pg_temp.expect(pg_temp.rows_in('organizations', 'bbbbbbbb-0000-4000-8000-000000000001') = 1, 'admin cannot see org B');
reset role;

select 'RLS TESTS PASSED' as result;
rollback;
