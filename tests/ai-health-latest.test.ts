import { describe, expect, it } from "vitest";
import { aiOutcome, directAiStatus } from "../src/lib/ai-connection";

describe("latest completed connection evidence", () => {
  const rows = [
    { action: "ops:ai_chart_review:failed:HTTP_401", at: "2026-11-06T16:21:00Z" },
    { action: "admin_ai_connection_test:OK", at: "2026-11-10T09:38:22Z" },
  ];
  const events = rows.flatMap((r) => {
    const e = aiOutcome(r);
    return e ? [e] : [];
  });
  it("Nov10 successful test supersedes Nov6 failures without deleting history", () => {
    expect(directAiStatus(true, events, 1)).toBe("connected");
    expect(events).toHaveLength(2);
    expect(events[1].connectionTest).toBe(true);
  });
  it("a newer failed chart review overrides the successful test", () => {
    const failed = aiOutcome({
      action: "ops:ai_chart_review:failed:HTTP_429",
      at: "2026-11-10T10:00:00Z",
    });
    expect(directAiStatus(true, failed ? [...events, failed] : events)).toBe("error");
  });
  it("a newer failed test overrides success", () => {
    const failed = aiOutcome({
      action: "admin_ai_connection_test:HTTP_401",
      at: "2026-11-10T10:00:00Z",
    });
    expect(directAiStatus(true, failed ? [...events, failed] : events)).toBe("error");
  });
  it("unrelated admin operations and malformed timestamps cannot prove connectivity", () => {
    expect(aiOutcome({ action: "admin_control_completed:hourly", at: rows[1].at })).toBeNull();
    expect(aiOutcome({ action: rows[1].action, at: "invalid" })).toBeNull();
  });
});
