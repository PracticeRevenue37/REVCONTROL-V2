#!/usr/bin/env bash
# CI ONLY: starts a DISPOSABLE local Supabase, applies every migration in supabase-source/migrations,
# then runs the RLS test, the audiology rules test and the golden engine test.
# Never point this at staging or production: it only talks to the local stack it starts.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
fail() { echo "::error title=$1::$2"; echo "| $1 | FAILED | $2 |" >> "$SUMMARY"; exit 1; }
pass() { echo "$1 passed"; echo "| $1 | passed | |" >> "$SUMMARY"; }

# Always discard this stack, including after assertion/startup failure.
cleanup() { (cd "$WORK" && supabase stop --no-backup >/dev/null 2>&1) || true; rm -rf "$WORK"; }
trap cleanup EXIT
command -v docker >/dev/null || fail "Local stack" "Docker is required; no hosted fallback is allowed"
command -v supabase >/dev/null || fail "Local stack" "Supabase CLI is required"
cd "$WORK"
supabase init --force >/dev/null
mkdir -p supabase/migrations
for f in "$ROOT"/supabase-source/migrations/*.sql; do
  cp "$f" "supabase/migrations/2026$(basename "$f")"
done
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor >"$WORK/start.log" 2>&1 \
  || fail "Local stack / migrations" "Fresh startup or migration application failed; inspect the private runner log"
pass "Migrations ($(ls supabase/migrations | wc -l) files)"
eval "$(supabase status -o env | sed 's/^/export /')"
DB="$DB_URL"
[[ "$DB" =~ ^postgres(ql)?://[^/]+@(127\.0\.0\.1|localhost):[0-9]+/ ]] || fail "Local stack" "Nonlocal database refused"
FAILED=0
RESULT_DIR="${RUNNER_TEMP:-$WORK}/database-results"
mkdir -p "$RESULT_DIR"
run_sql() {
  local file="$1" marker="${2:-}" name="$(basename "$1")" code=0
  psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$file" >"$RESULT_DIR/$name.txt" 2>&1 || code=$?
  if [ "$code" -ne 0 ] || { [ -n "$marker" ] && ! grep -q "$marker" "$RESULT_DIR/$name.txt"; }; then
    echo "::error title=$name::SQL assertion failed; see database-results/$name.txt"
    echo "| $name | FAILED | exit $code; assertion output in artifact |" >> "$SUMMARY"
    FAILED=1
  else pass "$name"; fi
}
run_sql "$ROOT/supabase-source/tests/rls_test.sql" "RLS TESTS PASSED"
for file in claim_scrubber_policy contracts_policy coder_quality enterprise_access; do
  run_sql "$ROOT/tests/sql/$file.sql"
done
run_sql "$ROOT/tests/sql/role_isolation_matrix.sql" "ISOLATION MATRIX PASSED"
cp "$RESULT_DIR/role_isolation_matrix.sql.txt" "${RUNNER_TEMP:-$WORK}/isolation-matrix.txt"
# Weaken ONLY this local copy inside the same rollback transaction as the real RLS test.
python3 - "$ROOT/supabase-source/tests/rls_test.sql" "$WORK/rls-negative.sql" <<'CONTROL'
import sys
source = open(sys.argv[1]).read()
if source.count('begin;') != 1:
    raise SystemExit('RLS negative control refused: transaction boundary changed')
source = source.replace('begin;', 'begin;\ncreate policy ci_negative_leak on public.organizations for select to authenticated using (true);', 1)
open(sys.argv[2], 'w').write(source)
CONTROL
code=0
psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$WORK/rls-negative.sql" >"$RESULT_DIR/rls-negative.txt" 2>&1 || code=$?
if [ "$code" -eq 0 ] || ! grep -q 'FAIL: owner A can read org B organizations' "$RESULT_DIR/rls-negative.txt"; then
  echo "::error title=RLS negative control::Known cross-practice leak was not caught by the real isolation assertion"
  echo "| RLS negative control | FAILED | expected cross-practice failure missing |" >> "$SUMMARY"
  FAILED=1
else pass "RLS negative control (known leak rejected)"; fi
# Both checked-in and regenerated audiology rules must pass.
run_sql "$ROOT/supabase-source/tests/audiology_rules_test.sql" "AUDIOLOGY RULES PASSED"
python3 "$ROOT/tools/generate_synthetic_data.py" "$WORK/data" >/dev/null
run_sql "$WORK/data/hearing/audiology_rules_test.sql" "AUDIOLOGY RULES PASSED"
[ "$FAILED" -eq 0 ] || fail "Database SQL checks" "One or more test files failed; golden execution stopped"

cd "$ROOT"
code=0
out=$(CI_LOCAL_SUPABASE=1 CI_GOLDEN_DATABASE_URL="$DB" SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  PHI_KEY="$(openssl rand -base64 32)" PHI_KEY_ID=ci PHI_SALT=ci-salt APP_ENV=development bun tools/ci_golden_engine.ts 2>&1) || code=$?
printf '%s\n' "$out" > "$RESULT_DIR/golden-engine.txt"
echo "$out"
[ $code -eq 0 ] || fail "Golden engine" "$(echo "$out" | grep -E 'GOLDEN ENGINE FAILED|Error' | head -1)"
pass "Golden engine"
