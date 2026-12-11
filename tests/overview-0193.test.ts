import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const BODY_PATH = "docs/0193_overview_ar_and_em_match.sql";
const RUN_PATH = "docs/0193_OVERVIEW_AR_AND_EM_MATCH_RUN.sql";

describe("0193 Overview A/R and Family medicine E/M alias SQL", () => {
  const body = readFileSync(BODY_PATH, "utf8");
  const run = readFileSync(RUN_PATH, "utf8");
  const sha = createHash("sha256").update(body).digest("hex");

  it("guards uploads.accept_real and both baseline function checksums", () => {
    expect(body).toContain("uploads.accept_real");
    expect(body).toContain("9c8215d6e28442ae30fe770ac9354ef0");
    expect(body).toContain("5afc96c254f96a3b2919b2c3d8e6c75c");
  });

  it("reads newest A/R snapshots without period_end cap and reuses days_in_ar KPI", () => {
    expect(body).not.toContain("as_of <= r.period_end");
    expect(body).toContain("WHERE k->>'key' = 'days_in_ar'");
    expect(body).toContain("REVOKE ALL ON FUNCTION public._overview_v1_compute(uuid, jsonb, uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;");
  });

  it("aliases family medicine to family practice in engine_em_distribution with unchanged grants", () => {
    expect(body).toContain("when 'family medicine' then 'family practice'");
    expect(body).toContain("REVOKE ALL ON FUNCTION public.engine_em_distribution(uuid) FROM PUBLIC, anon, authenticated;");
    expect(body).toContain("GRANT EXECUTE ON FUNCTION public.engine_em_distribution(uuid) TO service_role;");
  });

  it("wraps the exact body in one transaction with 0192 preflight and matching sha256", () => {
    expect(run).toContain("BEGIN;");
    expect(run).toContain("COMMIT;");
    expect(run).toContain("1796992292601");
    expect(run).toContain(body);
    expect(run).toContain(`VALUES ('${sha}'`);
  });
});