import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const sql = readFileSync(
  "supabase-source/migrations/0122_tier2_ai_health_gate_and_note_unavailable_log.sql",
  "utf8",
);
describe("Tier 2 server rules", () => {
  it("start_chart_review refuses after an AI failure in the last hour", () =>
    expect(sql).toMatch(
      /ops:ai_%:failed%' and at > now\(\) - interval '1 hour'\) then\s+raise exception 'AI review is unavailable/,
    ));
  it("Not available and Undo write who/when to the activity log", () => {
    expect(sql).toContain(
      "auth.uid(), e.org_id, case when p_unavailable then 'note_marked_unavailable' else 'note_unavailable_undone' end",
    );
  });
});
