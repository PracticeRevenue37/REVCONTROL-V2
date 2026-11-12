// CI ONLY: golden engine test against the DISPOSABLE local database started by `supabase start`.
// bun tools/ci_golden_engine.ts
// Loads tools/generate_synthetic_data.py output through the real parse-file code, starts an audit with the
// real start_audit SQL, runs every engine with the unchanged run_engine SQL, builds the report payload
// and compares it with golden_expected.json. Exits 1 with "GOLDEN ENGINE FAILED: <what changed>".
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { compareGolden, goldenFailures, type GoldenObservations } from "./golden-compare";

const env = (k: string) => process.env[k] ?? "";
const url = env("SUPABASE_URL");
if (env("CI_LOCAL_SUPABASE") !== "1" || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url)) {
  console.error(
    "BLOCKED: this test only runs against the local CI database (CI_LOCAL_SUPABASE=1, http://127.0.0.1).",
  );
  process.exit(1);
}
const anon = env("SUPABASE_ANON_KEY"),
  service = env("SUPABASE_SERVICE_ROLE_KEY");
const admin = createClient(url, service, { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { code?: string } | null }, step: string): T => {
  if (r.error) throw new Error(`${step}: request failed (${r.error.code ?? "UNKNOWN"})`);
  return r.data;
};

const dir = mkdtempSync(join(tmpdir(), "ci-golden-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
execFileSync("python3", [join(import.meta.dir, "generate_synthetic_data.py"), dir], {
  stdio: "ignore",
});
const golden = JSON.parse(
  readFileSync(join(import.meta.dir, "..", "docs", "golden_expected.json"), "utf8"),
);
// Refuse a drifting clock before creating synthetic users, uploads or audit rows.
const dbUrl = env("CI_GOLDEN_DATABASE_URL");
if (!/^postgres(ql)?:\/\/[^/]+@(127\.0\.0\.1|localhost):\d+\//.test(dbUrl))
  throw new Error("GOLDEN_CLOCK_BLOCKED: isolated SQL connection required");
const dbDate = execFileSync("psql", [dbUrl, "-X", "-A", "-t", "-c", "select current_date::text"], {
  encoding: "utf8",
}).trim();
if (dbDate !== golden.as_of)
  throw new Error(
    "GOLDEN_CLOCK_BLOCKED: database date does not match golden as_of; no fixed-clock pass claimed",
  );

// Synthetic owner (signup trigger creates the practice), uploads open, BAA signed.
const email = `golden-${Date.now()}@ci-test.invalid`,
  password = `Ci!${crypto.randomUUID()}`;
must(
  await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: "CI Golden Owner",
      practice_name: "Sunny Dermatology (CI TEST)",
      specialty: "Dermatology",
    },
  }),
  "create user",
);
must(
  await admin
    .from("engine_settings")
    .upsert({ key: "uploads.accept_real", value: true }, { onConflict: "key" }),
  "open uploads",
);
const user = createClient(url, anon, { auth: { persistSession: false } });
const session = must(await user.auth.signInWithPassword({ email, password }), "sign in").session;
if (!session) throw new Error("Golden owner session missing");
const orgId = must(await user.rpc("my_org_id"), "my_org_id") as string;
const ownerId = session.user.id;
// Current-version acceptance: agreement + details row through the service-only signing function.
must(
  await admin.rpc("baa_accept_v20261110" as never, {
    p_org: orgId,
    p_actor: ownerId,
    p_entity: "Sunny Dermatology (CI TEST)",
    p_address: "1 Synthetic Way, Testville, NY 10001",
    p_npi_tin: "12-3456789",
    p_signer: "CI Golden Owner",
    p_title: "Owner",
    p_email: email,
    p_hash: "91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0",
    p_ip: "192.0.2.10",
    p_agree: true,
  } as never),
  "accept current BAA",
);

process.env.SUPABASE_ANON_KEY = anon;
const { getHandler } = await import("../src/backend/fns/parse-file.server");
const parse = getHandler();
if (!parse) throw new Error("Parser handler missing");
for (const [file, type] of [
  ["charge_detail.csv", "charge_detail"],
  ["payment_detail.csv", "payment_detail"],
  ["ar_aging.csv", "ar_aging"],
  ["fee_schedule_bluecross.csv", "fee_schedule"],
  ["denial_report.csv", "denial_report"],
  ["cpt_frequency.csv", "cpt_frequency"],
]) {
  const path = `${orgId}/${crypto.randomUUID()}-${file}`,
    bytes = readFileSync(join(dir, file));
  must(
    await user.storage.from("uploads").upload(path, bytes, { contentType: "text/csv" }),
    `upload ${file}`,
  );
  const id = must(
    await user.rpc("register_file", {
      p_storage_path: path,
      p_original_name: file,
      p_report_type: type,
      p_size_bytes: bytes.length,
    }),
    `register ${file}`,
  );
  const res = await parse(
    new Request("http://ci/parse-file", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ file_id: id }),
    }),
  );
  if (!res.ok) throw new Error(`parse ${file}: HTTP ${res.status}`);
}
// Payer types are confirmed by the practice in the app; the generator's names map cleanly.
const runId = must(await user.rpc("start_audit"), "start_audit") as string;
const jobs = must(
  await admin.from("engine_jobs").select("engine").eq("run_id", runId),
  "engine jobs",
) as { engine: string }[];
for (const j of jobs)
  must(await admin.rpc("run_engine", { p_run: runId, p_engine: j.engine }), `engine ${j.engine}`);
const payload = must(
  await admin.rpc("build_report_payload", { p_run: runId }),
  "build_report_payload",
) as unknown;

const lines = await admin
  .from("claim_lines")
  .select("id", { count: "exact", head: true })
  .eq("org_id", orgId);
const claims = await admin
  .from("claims")
  .select("id", { count: "exact", head: true })
  .eq("org_id", orgId);
if (lines.error || claims.error) throw new Error("Golden counts request failed");
const counts = { claims: claims.count, claim_lines: lines.count };
const metrics = must(
  await admin.from("engine_jobs").select("engine,metrics").eq("run_id", runId),
  "engine observations",
) as { engine: string; metrics: unknown }[];
const providerLines = JSON.parse(
  execFileSync(
    "psql",
    [
      dbUrl,
      "-X",
      "-A",
      "-t",
      "-c",
      `select coalesce(jsonb_object_agg(full_name,n),'{}') from (select p.full_name,count(*) n from public.claim_lines l join public.claims c on c.id=l.claim_id join public.providers p on p.id=c.provider_id where l.org_id='${orgId}'::uuid group by p.full_name) s`,
    ],
    { encoding: "utf8" },
  ).trim(),
);
const observed: GoldenObservations = {
  providerLines,
  engines: Object.fromEntries(metrics.map((m) => [m.engine, m.metrics])),
};
// Independent synthetic source membership; never modify engines to add evidence.
const membership = JSON.parse(
  execFileSync(
    "psql",
    [
      dbUrl,
      "-X",
      "-A",
      "-t",
      "-c",
      `
with l as (select l.*, py.name payer from public.v_audit_lines l
 join public.payers py on py.id=l.payer_id where l.org_id='${orgId}'::uuid),
duplicate_groups as (select patient_hash,provider_id,cpt,dos,
 array_to_string(array(select unnest(modifiers) order by 1),',') mods,
 min(claim_number) original from l where not(modifiers && array['76','77'])
 group by patient_hash,provider_id,cpt,dos,array_to_string(array(select unnest(modifiers) order by 1),',')
 having count(distinct claim_id)>1),
biopsy as (select claim_id from l where cpt in ('11102','11104','11106') group by claim_id having count(*)>1),
destruction as (select patient_hash,dos from l group by patient_hash,dos
 having bool_or(cpt='17004') and bool_or(cpt in ('17000','17003'))),
underpaid_ids as (select distinct coalesce(d->>'id',d#>>'{}') id
 from public.findings f cross join lateral jsonb_array_elements(
 coalesce(f.evidence->'line_detail',f.evidence->'line_ids','[]'::jsonb)) d
 where f.run_id='${runId}'::uuid and f.org_id='${orgId}'::uuid and f.engine='underpayment')
select jsonb_build_object(
 'underpaidLines',(select coalesce(jsonb_agg(jsonb_build_object('id',l.line_id,'payer',l.payer,'cpt',l.cpt,'dos',l.dos)),'[]') from l join underpaid_ids u on u.id=l.line_id::text),
 'plantedClaims',jsonb_build_object(
 'derm_two_primary_biopsies',(select coalesce(jsonb_agg(distinct claim_number),'[]') from l where claim_id in(select claim_id from biopsy)),
 'derm_17004_with_17000',(select coalesce(jsonb_agg(distinct l.claim_number),'[]') from l join destruction d using(patient_hash,dos)),
 'missing_dx',(select coalesce(jsonb_agg(distinct claim_number),'[]') from l where cardinality(icd10)=0),
 'duplicates',(select coalesce(jsonb_agg(distinct l.claim_number),'[]') from l join duplicate_groups d
 on l.patient_hash=d.patient_hash and l.provider_id=d.provider_id and l.cpt=d.cpt and l.dos=d.dos
 and array_to_string(array(select unnest(l.modifiers) order by 1),',')=d.mods where l.claim_number<>d.original)))
`,
    ],
    { encoding: "utf8" },
  ).trim(),
);
observed.underpaidLines = membership.underpaidLines;
observed.plantedClaims = membership.plantedClaims;
const results = compareGolden(payload, golden, counts, observed);
for (const r of results)
  console.log(
    `${r.pass ? "PASS" : "FAIL"} ${r.metric}: actual ${r.actual}, expected ${r.expected}`,
  );
const failures = goldenFailures(results);
if (failures.length) {
  console.error(`GOLDEN ENGINE FAILED: ${failures.join("; ")}`);
  process.exit(1);
}
// Negative control changes only a copy of the observed output, never the engine or fixture.
const broken = structuredClone(payload);
broken.underpayments.period_usd += 1;
if (
  !goldenFailures(compareGolden(broken, golden, counts, observed)).some((f) =>
    f.startsWith("underpayment.variance_usd:"),
  )
) {
  console.error("GOLDEN NEGATIVE CONTROL FAILED: changed engine total was accepted");
  process.exit(1);
}
console.log(
  "GOLDEN NEGATIVE CONTROL PASSED: changed dollar output rejected by the real comparator",
);
console.log(
  `GOLDEN ENGINE PASSED: ${jobs.length} engines, ${lines.count} claim lines, ${results.length} checks match golden_expected.json`,
);
