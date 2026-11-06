#!/usr/bin/env bash
# CI ONLY: starts a DISPOSABLE local Supabase, applies every migration in supabase-source/migrations,
# then runs the RLS test, the audiology rules test and the golden engine test.
# Never point this at staging or production: it only talks to the local stack it starts.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
fail() { echo "::error title=$1::$2"; echo "| $1 | FAILED | $2 |" >> "$SUMMARY"; exit 1; }
pass() { echo "$1 passed"; echo "| $1 | passed | |" >> "$SUMMARY"; }

# A clean project folder so the app's own supabase/config.toml is never used or changed.
cd "$WORK" && supabase init --force >/dev/null
mkdir -p supabase/migrations
for f in "$ROOT"/supabase-source/migrations/*.sql; do
  # Supabase CLI needs <digits>_name.sql; prefix 2026 keeps the numbered order.
  cp "$f" "supabase/migrations/2026$(basename "$f")"
done
supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor >/tmp/supabase-start.log 2>&1 \
  || { tail -40 /tmp/supabase-start.log; fail "Migrations" "a migration failed to apply on a fresh database (see log above)"; }
pass "Migrations ($(ls supabase/migrations | wc -l) files)"
eval "$(supabase status -o env | sed 's/^/export /')"
DB="$DB_URL"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/supabase-source/tests/rls_test.sql" 2>&1)
echo "$out" | grep -q "RLS TESTS PASSED" || fail "RLS tests" "$(echo "$out" | grep -o 'FAIL:[^"]*' | head -3 | tr '\n' ' ')${out:+ }$(echo "$out" | tail -2 | tr '\n' ' ')"
pass "RLS tests"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/tests/sql/claim_scrubber_policy.sql" 2>&1)
code=$?
[ $code -eq 0 ] || fail "Claim scrubber policy" "SQL score or private-access assertion failed"
pass "Claim scrubber policy"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/tests/sql/contracts_policy.sql" 2>&1)
code=$?
[ $code -eq 0 ] || fail "Contract policy" "SQL expected payment or private-access assertion failed"
pass "Contract policy"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/tests/sql/coder_quality.sql" 2>&1)
code=$?
[ $code -eq 0 ] || fail "Coder quality" "Regression promotion or SLA assertion failed"
pass "Coder quality"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/tests/sql/enterprise_access.sql" 2>&1)
code=$?
[ $code -eq 0 ] || fail "Enterprise access" "Group isolation, API privileges or publication gate failed"
pass "Enterprise access"

out=$(psql "$DB" -v ON_ERROR_STOP=1 -X -q -f "$ROOT/tests/sql/role_isolation_matrix.sql" 2>&1)
echo "$out" > "${RUNNER_TEMP:-/tmp}/isolation-matrix.txt"
echo "| Isolation matrix counts | $(echo "$out" | grep -c ',PASS$') pass / $(echo "$out" | grep -c ',FAIL$') fail / $(echo "$out" | grep -c ',INFO$') info | |" >> "$SUMMARY"
echo "$out" | grep -q "ISOLATION MATRIX PASSED" || fail "Isolation matrix" "$(echo "$out" | grep ',FAIL$' | head -3 | tr '\n' ' ')"
pass "Isolation matrix"

python3 "$ROOT/tools/generate_synthetic_data.py" "$WORK/data" >/dev/null
out=$(psql "$DB" -X -q -f "$WORK/data/hearing/audiology_rules_test.sql" 2>&1)
echo "$out" | grep -q "AUDIOLOGY RULES PASSED" || fail "Audiology rules" "$(echo "$out" | grep -o 'AUDIOLOGY RULES FAILED.*' | head -1)"
pass "Audiology rules"

cd "$ROOT"
out=$(CI_LOCAL_SUPABASE=1 SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
  PHI_KEY="$(openssl rand -base64 32)" PHI_KEY_ID=ci PHI_SALT=ci-salt APP_ENV=development bun tools/ci_golden_engine.ts 2>&1)
code=$?; echo "$out"
[ $code -eq 0 ] || fail "Golden engine" "$(echo "$out" | grep -E 'GOLDEN ENGINE FAILED|Error' | head -1)"
pass "Golden engine"
