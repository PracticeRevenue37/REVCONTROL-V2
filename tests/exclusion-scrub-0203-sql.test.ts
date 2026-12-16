import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const plain = readFileSync("docs/0203_exclusion_speed_scrub_icd10.sql", "utf8");
const run = readFileSync("docs/0203_EXCLUSION_SPEED_SCRUB_ICD10_RUN.sql", "utf8");
const forward = run.slice(0, run.indexOf("/* UNDO"));
const undo = run.slice(run.indexOf("/* UNDO"));
const hash = createHash("sha256").update(readFileSync("docs/0203_exclusion_speed_scrub_icd10.sql")).digest("hex");

const migration = (file: string) => readFileSync(`supabase-source/migrations/${file}`, "utf8");

// The exact function body text (prosrc) between the dollar quotes, as in the migration that created it.
function bodyOf(file: string, header: RegExp): string {
  const s = migration(file);
  const m = header.exec(s);
  expect(m, `${file} header`).not.toBeNull();
  return s.slice(m!.index + m![0].length, s.indexOf("$$;", m!.index + m![0].length));
}
const md5 = (t: string) => createHash("md5").update(t).digest("hex");
const leieBody = bodyOf(
  "0007_0011a_audit_pipeline.sql",
  /create or replace function public\.engine_exclusion\(p_run uuid\) returns jsonb\nlanguage plpgsql security definer set search_path = public as \$\$/,
);
const samBody = bodyOf(
  "0048_sam_daily_extract.sql",
  /create or replace function public\.screen_sam\(p_run uuid\) returns jsonb\nlanguage plpgsql security definer set search_path = public as \$\$/,
);

// Pairs of [old, new] fragments, read back out of the plain file's $o$ / $n$ literals.
function fragmentPairs(text: string): Array<{ old: string; neu: string }> {
  return [...text.matchAll(/o text := \$o\$([\s\S]*?)\$o\$; n text := \$n\$([\s\S]*?)\$n\$;/g)].map((m) => ({
    old: m[1],
    neu: m[2],
  }));
}
const pairs = fragmentPairs(plain);

describe("0203 run file format", () => {
  it("uses the 0202 format with a 203-row guard and the 1797942692601 anchor", () => {
    expect(run.startsWith("-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.\nBEGIN;")).toBe(true);
    expect(forward).toMatch(/count\(\*\) FROM drizzle\.__drizzle_migrations\) <> 203 OR \(SELECT max\(created_at\) FROM drizzle\.__drizzle_migrations\) IS DISTINCT FROM 1797942692601/);
    expect(forward).toContain(plain);
    expect(forward).toMatch(/COMMIT;\nSELECT count\(\*\) AS journal_rows/);
  });
  it("journals the plain file's sha256 at 1798029092601 and guards the undo at 204 rows", () => {
    expect(forward).toContain(`VALUES ('${hash}', 1798029092601)`);
    expect(undo).toContain(`IS DISTINCT FROM '${hash}' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 204`);
    expect(undo).toContain(`hash='${hash}' AND created_at=1798029092601`);
    expect(undo.trimEnd().endsWith("*/")).toBe(true);
    expect((run.match(/\*\//g) ?? []).length).toBe(1);
  });
  it("never names the sandbox_exec role", () => {
    expect(run).not.toMatch(/sandbox_exec/);
  });
});

describe("0203 preflight pins the live bodies to the migrations", () => {
  it("the engine_exclusion and screen_sam md5 constants equal the migration bodies", () => {
    expect(plain).toContain(`'${md5(leieBody)}'`);
    expect(plain).toContain(`'${md5(samBody)}'`);
  });
  it("stops if the indexes exist, the norm_name function is not immutable, or no full ICD release is active", () => {
    expect(plain).toContain("STOP: 0203 indexes already exist");
    expect(plain).toContain("provolatile FROM pg_proc WHERE oid = 'public.norm_name(text)'::regprocedure) <> 'i'");
    expect(plain).toContain("status = 'active' AND row_count >= 10000");
    expect(plain).toContain("position('Payer enrollment on service date' IN pg_get_functiondef");
  });
  it("every replaced fragment occurs exactly once in its repo body (or in the scrubber source)", () => {
    expect(pairs).toHaveLength(3);
    expect(leieBody.split(pairs[0].old).length - 1).toBe(1);
    expect(samBody.split(pairs[1].old).length - 1).toBe(1);
    const s52 = migration("0052_pre_submission_claim_evaluation.sql");
    expect(s52.split(pairs[2].old).length - 1).toBe(1);
  });
});

describe("0203 indexes and grants", () => {
  it("creates the two expression and partial indexes on ref_leie and analyzes it", () => {
    expect(plain).toContain("CREATE INDEX ref_leie_norm_name_idx ON public.ref_leie (public.norm_name(last_name), public.norm_name(first_name));");
    expect(plain).toContain("CREATE INDEX ref_leie_npi_idx ON public.ref_leie (npi) WHERE npi IS NOT NULL;");
    expect(plain).toContain("ANALYZE public.ref_leie;");
  });
  it("adds no grant or revoke: the replaced functions keep their existing ACLs", () => {
    expect(plain).not.toMatch(/\bGRANT\b|\bREVOKE\b/);
  });
});

describe("0203 lookups keep the same candidates and order key", () => {
  it("LEIE: the two arms keep the original name and NPI predicates and the reinstate filter", () => {
    const [leie] = pairs;
    expect(leie.neu).toContain("norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn");
    expect(leie.neu).toContain("s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'");
    expect(leie.neu.split("l.reinstate_date is null or l.reinstate_date > current_date").length - 1).toBe(2);
    expect(leie.neu).toContain("union all");
    expect(leie.neu.trimEnd().endsWith("order by")).toBe(true);
    expect(leie.old).toContain("order by");
  });
  it("SAM: the two arms keep the version, name, NPI and termination filters", () => {
    const sam = pairs[1];
    expect(sam.neu.split("l.version = v_ver").length - 1).toBe(2);
    expect(sam.neu).toContain("norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn");
    expect(sam.neu).toContain("s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'");
    expect(sam.neu.split("l.termination_date is null or l.termination_date > current_date").length - 1).toBe(2);
  });
});

describe("0203 scrubber ICD-10 check", () => {
  const scrub = pairs[2];
  it("reads the active release tables by date of service with the billable rule", () => {
    expect(scrub.neu).toContain("FROM ref_icd10_release_codes i JOIN ref_icd10_releases rel ON rel.id=i.release_id");
    expect(scrub.neu).toContain("rel.status='active' AND rel.effective_from<=l.dos AND(rel.effective_until IS NULL OR l.dos<rel.effective_until)");
    expect(scrub.neu).toContain("coalesce(i.billable,true)");
    expect(scrub.neu).toContain("AND i.code=dx AND coalesce(i.billable,true)");
    expect(scrub.neu).not.toContain("replace(i.code");
  });
  it("no longer reads the legacy ref_icd10 table and keeps the 10000-code gate", () => {
    expect(scrub.neu).not.toMatch(/FROM ref_icd10 i|FROM ref_icd10\)/);
    expect(scrub.neu).toContain("coalesce(max(row_count),0) FROM ref_icd10_releases WHERE status='active')>=10000");
  });
  it("touches nothing else in the scrubber: the factor text and loop body are unchanged", () => {
    expect(scrub.old.endsWith(" LOOP")).toBe(true);
    expect(scrub.neu.endsWith(" LOOP")).toBe(true);
    expect(plain).not.toMatch(/scrub_factor\(/);
  });
});

describe("0203 undo", () => {
  it("reverses each replacement and drops the two indexes", () => {
    for (const p of pairs) {
      expect(undo).toContain(`o text := $o$${p.neu}$o$; n text := $n$${p.old}$n$;`);
    }
    expect(undo).toContain("DROP INDEX public.ref_leie_npi_idx;");
    expect(undo).toContain("DROP INDEX public.ref_leie_norm_name_idx;");
  });
});

describe("0203 line endings: a CRLF copy of the script still replaces exactly once", () => {
  const stripCR = (t: string) => t.replace(/\r/g, "");
  const crlfPlain = plain.replace(/\n/g, "\r\n");
  const crlfPairs = fragmentPairs(crlfPlain);

  it("the plain and run files are LF on disk", () => {
    expect(plain.includes("\r")).toBe(false);
    expect(run.includes("\r")).toBe(false);
  });
  it("every replace block strips CR from the live definition, the old text and the new text", () => {
    const strip = "def := replace(def, E'\\r', ''); o := replace(o, E'\\r', ''); n := replace(n, E'\\r', '');";
    expect(plain.split(strip).length - 1).toBe(3);
    expect(undo.split(strip).length - 1).toBe(3);
  });
  it("the CRLF copy's fragments, once CR is stripped, equal the LF fragments", () => {
    expect(crlfPairs).toHaveLength(3);
    crlfPairs.forEach((p, i) => {
      expect(stripCR(p.old)).toBe(pairs[i].old);
      expect(stripCR(p.neu)).toBe(pairs[i].neu);
    });
  });
  it("the stripped old fragment is found exactly once in the live body (the same check the DO blocks make)", () => {
    const leieDef = leieBody;
    const samDef = samBody;
    const count = (def: string, o: string) => (def.length - def.replace(o, "").length) / o.length;
    expect(count(leieDef, stripCR(crlfPairs[0].old))).toBe(1);
    expect(count(samDef, stripCR(crlfPairs[1].old))).toBe(1);
    const s52 = migration("0052_pre_submission_claim_evaluation.sql");
    expect(count(s52, stripCR(crlfPairs[2].old))).toBe(1);
  });
});

describe("0203 WHERE clauses", () => {
  it("every UPDATE and DELETE statement in the plain file and the undo has a WHERE", () => {
    for (const text of [plain, undo]) {
      const clean = text.replace(/--[^\n]*/g, "").replace(/'[^']*'/g, "''");
      const stmts = [...clean.matchAll(/(?:^|;)\s*((?:UPDATE|DELETE\s+FROM)\s+[a-z_.]+)/gim)].map((m) => {
        const start = m.index! + m[0].indexOf(m[1]);
        return clean.slice(start, clean.indexOf(";", start));
      });
      for (const st of stmts) expect(/\bWHERE\b/i.test(st), st.slice(0, 90)).toBe(true);
    }
  });
});
