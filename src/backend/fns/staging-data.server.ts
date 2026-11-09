// Staging-only admin service: "Seed test data" / "Reset test data" (PRD 16.2, 16.3).
// Refuses to run unless APP_ENV is development or staging. Loads a small deterministic
// synthetic dataset (fictional "Sunny Dermatology (TEST)", mirroring tools/generate_synthetic_data.py)
// into a test practice, with one test user per role. ALL DATA IS FICTIONAL.
// Secrets: APP_ENV, STAGING_TEST_PASSWORD (shared password for the seeded test users).
import { authenticatedSecurity } from "./_shared/security.server";
import { isProductionEnv, parseAppEnv } from "@/lib/app-env";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const SEED_MARKER = "staging-seed";
export const SEED_ROLES = ["practice_owner", "practice_member", "coder", "sales", "admin"] as const;
export const seedEmail = (role: string) => `staging+${role.replace("_", "-")}@revlens.test`;

/** Pure guard so it can be unit-tested: only non-production environments may seed or reset. */
export function stagingActionAllowed(appEnv: string | undefined): boolean {
  return !isProductionEnv(parseAppEnv(appEnv));
}

/** Deterministic PRNG (mulberry32) so every seed produces the same synthetic data. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function syntheticClaims(count = 240) {
  const r = rng(42);
  const cpts = [
    ["99213", 120],
    ["99214", 175],
    ["99215", 240],
    ["11102", 150],
    ["17000", 110],
    ["17110", 140],
  ] as const;
  const start = Date.UTC(2025, 9, 1),
    span = 350 * 86400000;
  return Array.from({ length: count }, (_, i) => {
    const [cpt, charge] = cpts[Math.floor(r() * cpts.length)];
    const provider = r() < 0.5 ? 0 : 1,
      payer = r() < 0.55 ? 0 : 1;
    const denied = r() < 0.08;
    const paid = denied ? 0 : Math.round(charge * (payer === 0 ? 0.62 : 0.74) * 100) / 100;
    return {
      n: i + 1,
      cpt,
      charge,
      paid,
      provider,
      payer,
      denied,
      dos: new Date(start + Math.floor(r() * span)).toISOString().slice(0, 10),
    };
  });
}

const ORG_TABLES = [
  "claim_lines",
  "claims",
  "payers",
  "provider_locations",
  "providers",
  "locations",
  "org_assignments",
  "invitations",
  "staff_roster",
  "questionnaire_responses",
  "crm_sync_log",
  "email_outbox",
  "conversion_events",
  "files",
  "baa_agreements",
];

export async function handleStagingData(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  if (!stagingActionAllowed(process.env["APP_ENV"]))
    return reply(
      { error: "This action is disabled in production.", code: "PRODUCTION_REFUSED" },
      403,
    );
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const { data: isAdmin } = await auth.db.rpc("is_admin");
  if (!isAdmin) return reply({ error: "Not allowed." }, 403);
  const { error: stepErr } = await auth.db.rpc("security_require_step_up");
  if (stepErr)
    return reply({ error: "Please confirm your identity first.", code: "STEP_UP_REQUIRED" }, 403);
  const body = (await request.json().catch(() => null)) as { action?: string } | null;
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const log = (action: string, org?: string) =>
    db
      .from("audit_log")
      .insert({ actor_id: auth.user.id, org_id: org ?? null, action, entity: "staging_data" });

  // Find every seeded org by marker
  const { data: seeded } = await db
    .from("organizations")
    .select("id")
    .contains("utm", { seed: SEED_MARKER });
  const seededIds = (seeded ?? []).map((o) => o.id as string);

  if (body?.action === "reset" || body?.action === "seed") {
    // Reset (also the first step of seeding, so seeding is repeatable)
    const { data: users } = await db
      .from("profiles")
      .select("id")
      .in("org_id", seededIds.length ? seededIds : ["00000000-0000-0000-0000-000000000000"]);
    for (const t of ORG_TABLES)
      if (seededIds.length)
        await db
          .from(t as never)
          .delete()
          .in("org_id", seededIds);
    for (const u of users ?? []) {
      await db.from("profiles").delete().eq("id", u.id);
      await db.auth.admin.deleteUser(u.id as string);
    }
    if (seededIds.length) await db.from("organizations").delete().in("id", seededIds);
    if (body.action === "reset") {
      await log("staging_reset");
      return reply({ ok: true, removedOrgs: seededIds.length });
    }
  } else return reply({ error: "Unknown action." }, 400);

  const password = process.env["STAGING_TEST_PASSWORD"];
  if (!password || password.length < 12)
    return reply(
      { error: "Set STAGING_TEST_PASSWORD (12+ characters) first.", code: "MISSING_SECRET" },
      409,
    );

  const { data: org, error: orgErr } = await db
    .from("organizations")
    .insert({
      name: "Sunny Dermatology (TEST)",
      specialty: "Dermatology",
      pm_system: "Other",
      provider_count: 2,
      is_test: true,
      lead_status: "baa_signed",
      utm: { seed: SEED_MARKER },
    } as never)
    .select("id")
    .single();
  const { data: staff, error: staffErr } = await db
    .from("organizations")
    .insert({
      name: "REVLENS Staff (TEST)",
      is_internal: true,
      is_test: true,
      utm: { seed: SEED_MARKER },
    } as never)
    .select("id")
    .single();
  if (orgErr || staffErr || !org || !staff)
    return reply({ error: "Could not create the test practice." }, 500);

  const created: { role: string; email: string }[] = [];
  for (const role of SEED_ROLES) {
    const email = seedEmail(role);
    const { data: u, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: `Test ${role.replace("_", " ")}` },
    });
    if (error || !u.user)
      return reply({ error: "Could not create a test user.", code: "USER_CREATE_FAILED" }, 500);
    const practice = role.startsWith("practice_");
    await db
      .from("profiles")
      .upsert({
        id: u.user.id,
        org_id: practice ? org.id : staff.id,
        full_name: `Test ${role.replace("_", " ")}`,
        role,
      } as never);
    if (role === "coder" || role === "sales")
      await db
        .from("org_assignments")
        .insert({ user_id: u.user.id, org_id: org.id, assignment: role } as never);
    created.push({ role, email });
  }

  // Staging only (this service refuses production): accept the placeholder test NPIs used below.
  await db
    .from("engine_settings")
    .upsert(
      {
        key: "providers.allow_test_npi",
        value: true,
        description: "Staging only: accept known test NPIs",
      } as never,
      { onConflict: "key" },
    );
  const { data: provs } = await db
    .from("providers")
    .insert([
      {
        org_id: org.id,
        full_name: "Dr Alice Smith (TEST)",
        npi: "1111111111",
        specialty: "Dermatology",
        credential: "MD",
      },
      {
        org_id: org.id,
        full_name: "Dr Bob Lee (TEST)",
        npi: "2222222222",
        specialty: "Dermatology",
        credential: "MD",
      },
    ] as never)
    .select("id");
  const { data: payers } = await db
    .from("payers")
    .insert([
      { org_id: org.id, name: "Medicare", payer_type: "medicare" },
      { org_id: org.id, name: "Blue Cross", payer_type: "commercial" },
    ] as never)
    .select("id");
  const rows = syntheticClaims();
  const { data: claims } = await db
    .from("claims")
    .insert(
      rows.map((c) => ({
        org_id: org.id,
        claim_number: `TEST-${String(c.n).padStart(5, "0")}`,
        patient_hash: `synthetic-${c.n % 90}`,
        provider_id: provs?.[c.provider]?.id,
        payer_id: payers?.[c.payer]?.id,
        dos: c.dos,
        pos: "11",
        total_charge: c.charge,
        total_paid: c.paid,
        status: c.denied ? "denied" : "paid",
      })) as never,
    )
    .select("id, claim_number");
  const byNum = new Map((claims ?? []).map((c) => [c.claim_number as string, c.id as string]));
  await db
    .from("claim_lines")
    .insert(
      rows.map((c) => ({
        claim_id: byNum.get(`TEST-${String(c.n).padStart(5, "0")}`),
        org_id: org.id,
        line_no: 1,
        cpt: c.cpt,
        units: 1,
        icd10: ["L57.0"],
        charge: c.charge,
        allowed: c.paid,
        paid: c.paid,
        carc: c.denied ? ["16"] : null,
      })) as never,
    );

  await log("staging_seed", org.id);
  return reply({ ok: true, orgId: org.id, users: created, claims: rows.length });
}

export const getHandler = () => handleStagingData;
