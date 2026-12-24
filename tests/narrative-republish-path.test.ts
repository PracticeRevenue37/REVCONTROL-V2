import { beforeEach, describe, expect, it, vi } from "vitest";
import * as summaryUsage from "../src/backend/fns/_shared/summary-usage.server";
import { publishQueued, republish } from "../src/backend/fns/run-audit.server";
import { BUILD_ID, NARRATIVE_CODE } from "../src/backend/fns/_shared/build-id.server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The quiet republish path end to end: republish -> buildAndSave -> narrate -> stored report.
// The database is an in-memory fake; only the AI call and the outbound function calls are mocked.
// Synthetic practice and claim data only.

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), disclosure: vi.fn(), op: vi.fn() }));
vi.mock("../src/backend/fns/_shared/runtime.server", () => ({
  localFetch: mocks.fetch,
  phiKeyBytes: vi.fn(),
  makeDeno: () => ({
    Deno: { env: { get: (key: string) => process.env[key] }, serve: vi.fn() },
    getHandler: vi.fn(),
  }),
}));
vi.mock("../src/backend/fns/_shared/disclosure.server", () => ({
  guardDisclosure: mocks.disclosure,
}));
vi.mock("../src/backend/fns/_shared/ops-events.server", () => ({ recordOp: mocks.op }));

const ORG = "org-synthetic";
const RUN = "run-synthetic";
const SENTENCE_TWO_CLAIMS =
  "2 claims in this period were denied: 1 fully denied and 1 partially denied.";
const CONTRADICTION =
  "This report does not include denial, accounts receivable (A/R) or collections data, so we cannot comment on those areas.";
const PAYLOAD = {
  meta: { practice: "SYNTHETIC TEST", tier: 1 },
  headline: { usd: 861.02 },
  findings: [],
};

type Row = Record<string, unknown>;

// Synthetic claims: c1 has two lines, both denied (fully denied); c2 has two lines, one denied (partially denied).
const TABLES: Record<string, Row[]> = {
  audit_runs: [
    {
      id: RUN,
      org_id: ORG,
      tier: 1,
      status: "complete",
      period_start: "2026-01-01",
      period_end: "2026-01-31",
    },
  ],
  organizations: [{ id: ORG, lead_status: "signed_up" }],
  claims: [
    { id: "c1", org_id: ORG, dos: "2026-01-10" },
    { id: "c2", org_id: ORG, dos: "2026-01-12" },
  ],
  claim_lines: [
    { id: "l1", claim_id: "c1" },
    { id: "l2", claim_id: "c1" },
    { id: "l3", claim_id: "c2" },
    { id: "l4", claim_id: "c2" },
  ],
  denials: [
    { id: "d1", org_id: ORG, claim_line_id: "l1" },
    { id: "d2", org_id: ORG, claim_line_id: "l2" },
    { id: "d3", org_id: ORG, claim_line_id: "l3" },
  ],
  prompt_versions: [
    {
      id: "prompt-1",
      task: "narrative",
      is_active: true,
      version: 1,
      body: "Synthetic summary instruction",
      model: "synthetic-model",
    },
  ],
  reports: [
    {
      id: "rep-1",
      run_id: RUN,
      version: 1,
      published_at: "2026-01-31T00:00:00Z",
      unpublished_at: null,
    },
  ],
};

function fakeDb(overrides: Record<string, { data?: unknown; error?: unknown }> = {}) {
  const inserted: Record<string, Row[]> = {};
  const rpcNames: string[] = [];
  const rpcResults: Record<string, { data?: unknown; error?: unknown }> = {
    build_report_payload: { data: structuredClone(PAYLOAD) },
    build_supplemental_audit: { error: { code: "PGRST202" } },
    feature_enabled: { data: false },
    run_hold_reason: { data: null },
    // Same counts as the fixture: c1 fully denied (l1, l2), c2 partially denied (l3 of l3, l4).
    report_denial_counts_0211: {
      data: { claims: 2, lines: 4, denied_claims: 2, fully_denied: 1, partially_denied: 1 },
    },
    ...overrides,
  };
  const from = (table: string) => {
    let rows = [...(TABLES[table] ?? [])];
    const builder = {
      select: () => builder,
      eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), builder),
      in: (c: string, vs: unknown[]) => ((rows = rows.filter((r) => vs.includes(r[c]))), builder),
      gte: () => builder,
      lte: () => builder,
      lt: () => builder,
      is: () => builder,
      not: () => builder,
      order: () => builder,
      limit: () => builder,
      range: (from: number, to: number) => ((rows = rows.slice(from, to + 1)), builder),
      single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { code: "PGRST116" } }),
      maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
      insert: (row: Row) => {
        const stored = { id: `${table}-${(inserted[table]?.length ?? 0) + 1}`, ...row };
        (inserted[table] ??= []).push(stored);
        return {
          select: () => ({ single: async () => ({ data: stored, error: null }) }),
          then: (ok: (v: unknown) => unknown) =>
            Promise.resolve({ data: stored, error: null }).then(ok),
        };
      },
      update: () => ({
        eq: () => ({ lt: () => ({ is: () => ({ not: () => Promise.resolve({ error: null }) }) }) }),
      }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
    };
    return builder;
  };
  return {
    db: {
      from,
      rpc: (name: string) => {
        rpcNames.push(name);
        return Promise.resolve(rpcResults[name] ?? { data: null, error: null });
      },
    },
    inserted,
    rpcNames,
  };
}

/** One AI reply per call: the tool result carries the given paragraphs. */
function aiReply(paragraphs: string[]) {
  mocks.fetch.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          content: [
            {
              type: "tool_use",
              name: "submit_report_summary",
              input: { paragraphs, next_steps: [] },
            },
          ],
        }),
      ),
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-test-credential");
  mocks.fetch.mockReset();
  mocks.disclosure.mockReset();
  mocks.op.mockReset();
  vi.spyOn(summaryUsage, "summaryUsageFetch").mockReturnValue(mocks.fetch);
});

describe("quiet republish stores a narrative that agrees with the denial counts", () => {
  it("rejects AI text that says denial data is missing, and stores the template with the availability sentence", async () => {
    aiReply(["Revenue opportunity is $861.", CONTRADICTION]);
    const { db, inserted } = fakeDb();

    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");

    const stored = inserted.reports[0].payload as {
      narrative: { source: string; paragraphs?: string[] };
    };
    expect(mocks.fetch).toHaveBeenCalledTimes(2); // first try and the one retry
    expect(stored.narrative.source).toBe("template");
    const text = JSON.stringify(stored.narrative);
    expect(text).toContain(SENTENCE_TWO_CLAIMS);
    expect(text).not.toContain("does not include denial");
  });

  it("keeps accurate AI text and appends the availability sentence on the republish path", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb();

    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");

    const stored = inserted.reports[0].payload as {
      narrative: { source: string; paragraphs: string[] };
    };
    expect(stored.narrative.source).toBe("claude");
    expect(stored.narrative.paragraphs).toEqual([
      "Revenue opportunity is $861.",
      SENTENCE_TWO_CLAIMS,
    ]);
  });

  it("is quiet: it logs republish_report, sends no outbound function call, and only one new version", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb();

    const result = await republish(
      db as never,
      RUN,
      "Synthetic republish check",
      "actor-synthetic",
    );

    expect(inserted.audit_log[0]).toMatchObject({ action: "republish_report", entity: "reports" });
    expect(mocks.fetch.mock.calls.some(([url]) => String(url).includes("/functions/v1/"))).toBe(
      false,
    );
    expect(inserted.reports).toHaveLength(1);
    expect(inserted.reports[0].version).toBe(2);
    expect(result).toMatchObject({ version: 2, held: false, narrative_source: "claude" });
  });

  it("does not run the publish-only steps (monitoring, CRM, email) and does not call the outbound functions", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, rpcNames } = fakeDb();

    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");

    expect(rpcNames).toContain("build_report_payload");
    expect(rpcNames).not.toContain("publish_monitoring_follow_ups");
    expect(mocks.fetch.mock.calls.some(([url]) => String(url).includes("crm-sync"))).toBe(false);
    expect(mocks.fetch.mock.calls.some(([url]) => String(url).includes("send-email"))).toBe(false);
  });
});

describe("narratives carry the build that wrote them", () => {
  it("stores the build on the narrative and on the ai_narrative ops row", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb();

    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");

    const stored = inserted.reports[0].payload as { narrative: { build?: string } };
    expect(stored.narrative.build).toBe(BUILD_ID);
    expect(mocks.op).toHaveBeenCalledWith("ai_narrative", true, undefined, RUN, BUILD_ID);
  });

  it("does not reuse a narrative stored by another build: the summary is written again", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb();
    const stale = {
      build: "older-build",
      source: "claude",
      paragraphs: ["STALE OLD TEXT"],
      next_steps: [],
      model: null,
    };

    await publishQueued(db as never, RUN, 1, stale as never);

    const stored = inserted.reports[0].payload as {
      narrative: { build?: string; paragraphs: string[] };
    };
    expect(mocks.fetch).toHaveBeenCalled();
    expect(JSON.stringify(stored.narrative)).not.toContain("STALE OLD TEXT");
    expect(stored.narrative.build).toBe(BUILD_ID);
  });

  it("reuses a narrative written by the same build without a second AI call", async () => {
    const { db, inserted } = fakeDb();
    const current = {
      build: BUILD_ID,
      code: NARRATIVE_CODE,
      source: "claude",
      paragraphs: ["Same build text."],
      next_steps: [],
      model: null,
    };

    await publishQueued(db as never, RUN, 1, current as never);

    const stored = inserted.reports[0].payload as { narrative: { paragraphs: string[] } };
    // Only the AI host is checked: the queued publish still calls crm-sync and send-email, as before.
    expect(mocks.fetch.mock.calls.some(([url]) => String(url).includes("anthropic"))).toBe(false);
    expect(stored.narrative.paragraphs).toEqual(["Same build text."]);
  });

  it("does not reuse a narrative from the same build string but another code version", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb();
    const earlier = {
      build: BUILD_ID,
      code: "0210-1",
      source: "claude",
      paragraphs: ["Earlier code text."],
      next_steps: [],
      model: null,
    };

    await publishQueued(db as never, RUN, 1, earlier as never);

    const stored = inserted.reports[0].payload as {
      narrative: { paragraphs: string[]; code?: string | null };
    };
    expect(mocks.fetch.mock.calls.some(([url]) => String(url).includes("anthropic"))).toBe(true);
    expect(stored.narrative.paragraphs).not.toContain("Earlier code text.");
    expect(stored.narrative.code).toBe(NARRATIVE_CODE);
  });

  it("the Vite build defines the build identifier from git, with a fallback", () => {
    const cfg = readFileSync(join(__dirname, "..", "vite.config.ts"), "utf8");
    expect(cfg).toContain("define: { __APP_BUILD__: JSON.stringify(buildId()) }");
    expect(cfg).toContain("git rev-parse --short=12 HEAD");
    expect(cfg).toContain('return "unknown"');
  });
});

describe("every denial-count outcome writes one ops row on the republish path", () => {
  it("ok: counts read from the RPC", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db } = fakeDb();
    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");
    expect(mocks.op).toHaveBeenCalledWith("denial_counts", true, undefined, RUN, BUILD_ID);
  });

  it("null: the RPC returns no counts", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = fakeDb({ report_denial_counts_0211: { data: null } });
    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");
    expect(mocks.op).toHaveBeenCalledWith(
      "denial_counts",
      false,
      "DENIAL_COUNTS_NULL",
      RUN,
      BUILD_ID,
    );
    const stored = inserted.reports[0].payload as { narrative: { code?: string | null } };
    expect(stored.narrative.code).toBe(NARRATIVE_CODE);
  });

  it("failed: the RPC returns an error, logged with a fixed code and no database text", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db } = fakeDb({
      report_denial_counts_0211: { error: { message: "secret text", code: "42883" } },
    });
    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");
    expect(mocks.op).toHaveBeenCalledWith(
      "denial_counts",
      false,
      "DENIAL_COUNTS_RPC_FAILED",
      RUN,
      BUILD_ID,
    );
    expect(JSON.stringify(mocks.op.mock.calls)).not.toContain("secret text");
  });
});

// Tier 2 is the shape of a real chart-review run. The RPC returns a jsonb object (not an array), as PostgREST sends it.
const TIER2_COUNTS = {
  claims: 150,
  lines: 400,
  denied_claims: 120,
  fully_denied: 47,
  partially_denied: 73,
};
const TIER2_SENTENCE =
  "120 claims in this period were denied: 47 fully denied and 73 partially denied.";

describe("Tier 2 republish: denial counts reach the sentence and the post-check", () => {
  const tier2 = (extra: Record<string, { data?: unknown; error?: unknown }> = {}) =>
    fakeDb({
      build_report_payload: {
        data: { ...structuredClone(PAYLOAD), meta: { practice: "SYNTHETIC TEST", tier: 2 } },
      },
      report_denial_counts_0211: { data: TIER2_COUNTS },
      ...extra,
    });

  it("denial_counts ok: a stored narrative that says there is no denial data is rejected, and the sentence has the counts", async () => {
    aiReply(["Revenue opportunity is $861.", CONTRADICTION]);
    const { db, inserted } = tier2();
    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");
    expect(mocks.op).toHaveBeenCalledWith("denial_counts", true, undefined, RUN, BUILD_ID);
    const stored = inserted.reports[0].payload as {
      narrative: { source: string; paragraphs?: string[] };
    };
    expect(mocks.fetch).toHaveBeenCalledTimes(2); // the no-data text is tried, rejected, and retried once
    expect(stored.narrative.source).toBe("template");
    const text = JSON.stringify(stored.narrative);
    expect(text).toContain(TIER2_SENTENCE);
    expect(text).not.toContain("does not include denial");
    expect(text).not.toContain("not available");
  });

  it("denial_counts ok: an accurate AI text keeps its wording and ends with the sentence", async () => {
    aiReply(["Revenue opportunity is $861."]);
    const { db, inserted } = tier2();
    await republish(db as never, RUN, "Synthetic republish check", "actor-synthetic");
    const stored = inserted.reports[0].payload as {
      narrative: { source: string; paragraphs: string[] };
    };
    expect(stored.narrative.source).toBe("claude");
    expect(stored.narrative.paragraphs).toEqual(["Revenue opportunity is $861.", TIER2_SENTENCE]);
  });
});
