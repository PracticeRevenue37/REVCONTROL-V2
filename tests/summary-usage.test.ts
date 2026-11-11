import { expect, it, vi } from "vitest";
import { summaryUsageFetch } from "../src/backend/fns/_shared/summary-usage.server";
import { recordedSummaryCost } from "../src/lib/ai-metrics";
it("one synthetic summary reserves one row and records model/version/tokens/duration without content", async () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const finish = vi.fn().mockResolvedValue({ error: null });
  const update = vi.fn(() => ({ eq: finish }));
  const fetcher = vi.fn().mockResolvedValue(Response.json({ usage: { input_tokens: 1000, output_tokens: 100 }, content: "synthetic-private" }));
  await summaryUsageFetch({ from: () => ({ insert, update }) } as never, fetcher, "synthetic-model", 2)("https://example.test");
  expect(insert).toHaveBeenCalledTimes(1);
  expect(insert.mock.calls[0][0]).toMatchObject({ run_id: null, model: "synthetic-model", prompt_version: 2 });
  expect(update.mock.calls[0][0]).toMatchObject({ status: "response", input_tokens: 1000, output_tokens: 100, duration_ms: expect.any(Number) });
  expect(JSON.stringify(update.mock.calls)).not.toContain("synthetic-private");
});
it("configured $3/$15 rates produce $0.0045 for the synthetic summary-only case", () => {
  expect(recordedSummaryCost([{ run_id: "synthetic-run", status: "response", input_tokens: 1000, output_tokens: 100 }], [{ key: "cost.token_price_input_per_mtok", value: 3 },{ key: "cost.token_price_output_per_mtok", value: 15 }], [{id:"synthetic-run",tier:1,status:"complete",finished_at:"2026-11-11T00:00:00Z"}])).toBe(0.0045);
});
it("missing usage and empty calls never become zero cost", () => {
  expect(recordedSummaryCost([], [], [])).toBeNull();
  expect(recordedSummaryCost([{run_id:null,status:"response",input_tokens:null,output_tokens:null}], [{key:"cost.token_price_input_per_mtok",value:3},{key:"cost.token_price_output_per_mtok",value:15}], [])).toBeNull();
});