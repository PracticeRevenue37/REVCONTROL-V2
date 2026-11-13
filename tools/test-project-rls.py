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
                    or test.get('admin_expect') not in ('allow', 'deny')):
                raise ValueError('BLOCKED: reviewed signatures, SELECT calls and expectations required')
    return calls


def extra_sql(calls):
    sql = ["""
-- The backend staging marker is checked again inside the same transaction before probes.
DO $$ BEGIN
 IF NOT coalesce((SELECT value = 'true'::jsonb FROM engine_settings WHERE key='env.is_staging'),false)
 THEN RAISE EXCEPTION 'STAGING_MARKER_REQUIRED'; END IF;
END $$;
CREATE TEMP TABLE tested_admin(signature text primary key);
"""]
    for name, tests in calls.items():
        for test in tests:
            signature = test['signature'].replace("'", "''")
            statement = test['sql'].replace("'", "''")
            # Positive admin call and all five unauthorized roles use identical valid arguments.
            sql.append(f"INSERT INTO tested_admin VALUES ('{signature}');")
            sql.append(f"""DO $$ DECLARE p text; r text; e text; BEGIN
 FOREACH p IN ARRAY ARRAY['owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon'] LOOP
  r := pg_temp.iso_value(p, '{statement}');
  e := CASE WHEN p='admin' AND '{test['admin_expect']}'='allow' THEN 'allowed' ELSE 'none' END;
  INSERT INTO iso_results VALUES(p,'admin-fn:{signature}','execute',r,e,
   CASE WHEN e='allowed' AND r LIKE 'ok:%' THEN 'pass'
        WHEN e='none' AND r='error 42501' THEN 'pass'
        ELSE 'FAIL' END);
 END LOOP;
END $$;""")
    sql.append("""
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname LIKE 'admin\\_%' ESCAPE '\\'
   AND NOT EXISTS (SELECT 1 FROM tested_admin t WHERE to_regprocedure('public.'||t.signature)=p.oid))
 THEN RAISE EXCEPTION 'ADMIN_OVERLOAD_COVERAGE_MISSING'; END IF;
 IF EXISTS (SELECT 1 FROM tested_admin t WHERE to_regprocedure('public.'||t.signature) IS NULL)
 THEN RAISE EXCEPTION 'ADMIN_FIXTURE_SIGNATURE_STALE'; END IF;
END $$;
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
    source = source.replace('-- Probe helper:', fixture + '\n-- Probe helper:', 1)
    source = source.replace(marker, extra_sql(calls) + '\n' + marker, 1)
    # Never export raw SQL errors or outputs: iso results contain only names, counters and fixed codes.
    source = source.replace("'not seeded: ' || sqlstate", "'not seeded: ' || sqlstate")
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
            records.append(dict(zip(('persona','object','action','observed','expected','verdict'), row)))
    passed = result.returncode == 0 and bool(records) and all(r['verdict'] == 'pass' for r in records)
    Path(args.output).write_text(json.dumps({'status': 'PASS' if passed else 'BLOCKED_OR_FAIL',
        'checks': records, 'process_ok': result.returncode == 0,
        'note': 'No skipped/informational probes count as acceptance; all writes rolled back.'}, indent=2))
    if not passed:
        raise RuntimeError('BLOCKED_OR_FAIL: fixture, permission or coverage assertion incomplete; see fixed-field report')


if __name__ == '__main__':
    try:
        main()
    except Exception:
        print('BLOCKED_OR_FAIL: staging role suite did not complete; no private error output retained.')
        raise SystemExit(1)