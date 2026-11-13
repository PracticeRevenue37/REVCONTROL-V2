"""Staging-only transactional role matrix. Never deploys policies or migrations."""
import csv
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from staging_suite_guard import database_target, require_staging

ROOT = Path(__file__).resolve().parent.parent
PERSONAS = ('owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon')


def admin_inventory():
    # New routines not explicitly exercised by the private fixture manifest block acceptance.
    names = set()
    pattern = re.compile(r'create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?(admin_\w+)\s*\(', re.I)
    for path in sorted((ROOT / 'supabase-source/migrations').glob('*.sql')):
        names.update(m.lower() for m in pattern.findall(path.read_text()))
    return sorted(names)


def validate_manifest(manifest, inventory):
    if manifest.get('synthetic_generator') != 'tools/generate_synthetic_data.py':
        raise ValueError('BLOCKED: generator-only fixture provenance required')
    calls = manifest.get('admin_functions', {})
    if set(calls) != set(inventory):
        raise ValueError('BLOCKED: every admin function needs an explicit valid fixture call')
    for name, tests in calls.items():
        if not tests or not isinstance(tests, list):
            raise ValueError('BLOCKED: every overload requires a fixture call')
        for test in tests:
            if (not isinstance(test.get('signature'), str) or not test['signature'].startswith(name + '(')
                    or not isinstance(test.get('sql'), str) or not test['sql'].strip().lower().startswith('select ')
                    or set(test.get('expected', {})) != set(PERSONAS)
                    or any(v not in ('allow', 'deny') for v in test['expected'].values())
                    or not test.get('postcondition_sql') or not test.get('denial_sqlstates')
                    or ('P0001' in test['denial_sqlstates'] and not test.get('denial_messages'))):
                raise ValueError('BLOCKED: reviewed signatures, SELECT calls and expectations required')
    tables = manifest.get('tables', {})
    if not tables:
        raise ValueError('BLOCKED: explicit table/action expectations required')
    for name, expectations in tables.items():
        if not re.fullmatch(r'[a-z][a-z0-9_]*', name) or set(expectations) != set(PERSONAS):
            raise ValueError('BLOCKED: all personas required for every table')
        for actions in expectations.values():
            if set(actions) != {'select','insert','update','delete'} or any(v not in ('allow','deny') for v in actions.values()):
                raise ValueError('BLOCKED: every table action needs a reviewed expectation')
    return calls


def extra_sql(calls, tables):
    sql = ["""
-- The backend staging marker is checked again inside the same transaction before probes.
DO $$ BEGIN
 IF NOT coalesce((SELECT value = 'true'::jsonb FROM engine_settings WHERE key='env.is_staging'),false)
 THEN RAISE EXCEPTION 'STAGING_MARKER_REQUIRED'; END IF;
END $$;
CREATE TEMP TABLE tested_admin(signature text primary key);
CREATE TEMP TABLE reviewed_table(tbl text, persona text, action text, expected text, PRIMARY KEY(tbl,persona,action));
"""]
    for table, expectations in tables.items():
        for persona, actions in expectations.items():
            for action, expected in actions.items():
                sql.append(f"INSERT INTO reviewed_table VALUES('{table}','{persona}','{action}','{expected}');")
    for name, tests in calls.items():
        for test in tests:
            signature = test['signature'].replace("'", "''")
            statement = test['sql'].replace("'", "''")
            # Positive admin call and all five unauthorized roles use identical valid arguments.
            sql.append(f"INSERT INTO tested_admin VALUES ('{signature}');")
            cases = ' '.join(f"WHEN p='{p}' THEN '{test['expected'][p]}'" for p in PERSONAS)
            # Trusted fixture supplies a single Boolean SELECT that checks the actual mutation/read.
            postcondition = test['postcondition_sql'].replace("'", "''")
            states = test['denial_sqlstates']
            if not all(re.fullmatch(r'[A-Z0-9]{5}', s) for s in states):
                raise ValueError('BLOCKED: reviewed denial SQLSTATE list required')
            denied = ','.join("'error " + s + "'" for s in states)
            messages = "ARRAY[" + ','.join("'" + m.replace("'","''") + "'" for m in test.get('denial_messages', [])) + "]::text[]"
            sql.append(f"""DO $$ DECLARE p text; r text; e text; BEGIN
 FOREACH p IN ARRAY ARRAY['owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon'] LOOP
  r := pg_temp.iso_admin_checked(p, '{statement}', '{postcondition}', {messages});
  e := CASE {cases} ELSE 'deny' END;
  INSERT INTO iso_results VALUES(p,'admin-fn:{signature}','execute',r,e,
   CASE WHEN e='allow' AND r='ok:true' THEN 'pass'
        WHEN e='deny' AND r IN ({denied}) THEN 'pass'
        ELSE 'FAIL' END);
 END LOOP;
END $$;""")
    sql.append("""
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_tables t WHERE t.schemaname='public'
  AND NOT EXISTS (SELECT 1 FROM reviewed_table r WHERE r.tbl=t.tablename))
 THEN RAISE EXCEPTION 'TABLE_EXPECTATION_COVERAGE_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM reviewed_table t WHERE NOT EXISTS
  (SELECT 1 FROM iso_results r WHERE r.object=t.tbl AND r.persona=t.persona AND r.action=t.action))
 THEN RAISE EXCEPTION 'TABLE_PROBE_COVERAGE_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname LIKE 'admin\\_%' ESCAPE '\\'
   AND NOT EXISTS (SELECT 1 FROM tested_admin t WHERE to_regprocedure('public.'||t.signature)=p.oid))
 THEN RAISE EXCEPTION 'ADMIN_OVERLOAD_COVERAGE_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM tested_admin t WHERE to_regprocedure('public.'||t.signature) IS NULL)
 THEN RAISE EXCEPTION 'ADMIN_FIXTURE_SIGNATURE_STALE'; END IF;
END $$;
-- Re-evaluate every declared table from explicit rules. Errors other than 42501 cannot prove denial.
UPDATE iso_results r SET expected=t.expected, verdict=CASE
 WHEN t.expected='allow' AND r.result ~ '^[1-9][0-9]*$' THEN 'pass'
 WHEN t.expected='deny' AND r.result IN ('0','error 42501') THEN 'pass'
 ELSE 'FAIL' END
 FROM reviewed_table t WHERE r.object=t.tbl AND r.persona=t.persona AND r.action=t.action;
-- Legacy specialized probes remain useful, but blocked positives and unrelated errors must fail.
-- Acceptance subset is exhaustive tables + admin signatures; old smoke assertions stay separate.
DELETE FROM iso_results WHERE object NOT IN (SELECT tbl FROM reviewed_table)
 AND object NOT LIKE 'admin-fn:%' AND persona<>'setup';
""")
    return '\n'.join(sql)


def main():
    require_staging()
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--inventory', action='store_true', help='Write source routine names only; no target connection')
    parser.add_argument('--manifest')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    if args.inventory:
        Path(args.output).write_text(json.dumps({'source_admin_functions': admin_inventory(), 'status': 'REVIEW_REQUIRED'}, indent=2))
        return
    connection = database_target()
    if not args.manifest:
        raise ValueError('BLOCKED: private reviewed fixture manifest required')
    manifest = json.loads(Path(args.manifest).read_text())
    calls = validate_manifest(manifest, admin_inventory())
    if manifest.get('outbound_workers_disabled') is not True:
        raise ValueError('BLOCKED: isolated database workers must be stopped externally')
    source = (ROOT / 'tests/sql/role_isolation_matrix.sql').read_text()
    marker = '-- CSV mode quotes fields'
    if source.count(marker) != 1:
        raise ValueError('BLOCKED: matrix boundary changed')
    # Explicit synthetic rows/proofs can be supplied by the staging operator; never reuse live rows.
    fixture = manifest.get('fixture_sql', '')
    if not isinstance(fixture, str) or not fixture.strip():
        raise ValueError('BLOCKED: current synthetic session/BAA/QA proofs required')
    # Prohibit psql includes/commands and transaction escapes in operator-supplied SQL.
    if re.search(r'(?im)^\s*\\|\b(commit|rollback|create\s+policy|alter\s+policy)\b', fixture):
        raise ValueError('BLOCKED: fixture may not escape rollback or change policies')
    if source.count('-- Probe helper:') != 1:
        raise ValueError('BLOCKED: fixture boundary changed')
    source = source.replace('-- Probe helper:', fixture + '\n-- Probe helper:', 1)
    checked_helper = """
CREATE FUNCTION pg_temp.iso_admin_checked(persona text, statement text, postcondition text, denial_messages text[])
 RETURNS text LANGUAGE plpgsql AS $$ DECLARE u record; ok boolean; BEGIN
 SELECT * INTO u FROM iso_p WHERE label=persona;
 BEGIN
  IF persona='anon' THEN
   PERFORM set_config('request.jwt.claims','{"role":"anon"}',true); SET LOCAL ROLE anon;
  ELSE
   PERFORM set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',u.id,'session_id',u.sess,'aal','aal2')::text,true);
   SET LOCAL ROLE authenticated;
  END IF;
  EXECUTE statement;
  EXECUTE postcondition INTO ok;
  RAISE EXCEPTION USING errcode='P0999',message=CASE WHEN ok IS TRUE THEN 'true' ELSE 'false' END;
 EXCEPTION WHEN OTHERS THEN
  IF sqlstate='P0999' THEN RETURN 'ok:'||sqlerrm; END IF;
  IF sqlstate='P0001' AND NOT (sqlerrm=ANY(denial_messages)) THEN RETURN 'unexpected business refusal'; END IF;
  RETURN 'error '||sqlstate;
 END;
END $$;
"""
    source = source.replace(marker, checked_helper + '\n' + marker, 1)
    source = source.replace(marker, extra_sql(calls, manifest['tables']) + '\n' + marker, 1)
    # Verify marker before any matrix seed write, not at the end of the transaction.
    safety = """DO $$ BEGIN
 IF NOT coalesce((SELECT value='true'::jsonb FROM public.engine_settings WHERE key='env.is_staging'),false)
 THEN RAISE EXCEPTION 'STAGING_MARKER_REQUIRED'; END IF;
 IF coalesce((SELECT value='true'::jsonb FROM public.engine_settings WHERE key='uploads.accept_real'),true)
 THEN RAISE EXCEPTION 'REAL_UPLOADS_MUST_BE_OFF'; END IF;
 IF EXISTS (SELECT 1 FROM cron.job WHERE active) THEN RAISE EXCEPTION 'SCHEDULES_MUST_BE_STOPPED'; END IF;
END $$;"""
    source = source.replace('begin;', 'begin;\n' + safety, 1)
    with tempfile.TemporaryDirectory(prefix='staging-rls-') as directory:
        path = Path(directory) / 'matrix.sql'
        path.write_text(source)
        path.chmod(0o600)
        # Connection string is kept in a private environment variable, never command-line arguments.
        result = subprocess.run(['psql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', str(path)],
                                env={**os.environ, 'PGDATABASE': connection}, capture_output=True, text=True, timeout=600)
    records = []
    for row in csv.reader(io.StringIO(result.stdout)):
        if len(row) == 6 and row[0] in ('owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon','setup'):
            # Some legacy RPC observations contain JSON; retain only classification, never payloads.
            observed = row[3] if re.fullmatch(r'\d+|error [A-Z0-9]{5}',row[3]) else 'returned' if row[3].startswith('ok:') else 'blocked'
            row[3] = observed
            records.append(dict(zip(('persona','object','action','observed','expected','verdict'), row)))
    passed = result.returncode == 0 and bool(records) and all(r['verdict'] == 'pass' for r in records)
    Path(args.output).write_text(json.dumps({'status': 'PASS' if passed else 'BLOCKED_OR_FAIL',
        'checks': records, 'process_ok': result.returncode == 0,
        'note': 'No skipped/informational probes count as acceptance; all writes rolled back.'}, indent=2))
    Path(args.output).chmod(0o600)
    if not passed:
        raise RuntimeError('BLOCKED_OR_FAIL: fixture, permission or coverage assertion incomplete; see fixed-field report')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('BLOCKED_OR_FAIL: staging role suite did not complete; no private error output retained.')
        raise SystemExit(1)