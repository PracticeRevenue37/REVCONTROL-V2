import { expect, it, vi } from "vitest";
import { summaryUsageFetch } from "../src/backend/fns/_shared/summary-usage.server";

it("records synthetic model, prompt version, tokens and duration without response text", async () => {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const finish = vi.fn().mockResolvedValue({ error: null });
  const update = vi.fn(() => ({ eq: finish }));
  const fetcher = vi.fn().mockResolvedValue(Response.json({ usage: { input_tokens: 1000, output_tokens: 100 }, content: "synthetic-private" }));
  const response = await summaryUsageFetch({ from: () => ({ insert, update }) } as never, fetcher, "synthetic-model", 2)("https://example.test");
  expect(insert).toHaveBeenCalledTimes(1);
  expect(insert.mock.calls[0][0]).toMatchObject({ run_id: null, model: "synthetic-model", prompt_version: 2 });
  expect(update.mock.calls[0][0]).toMatchObject({ status: "response", input_tokens: 1000, output_tokens: 100, duration_ms: expect.any(Number) });
  expect(JSON.stringify(update.mock.calls)).not.toContain("synthetic-private");
  expect((await response.json()).usage.input_tokens).toBe(1000);
});

it("refuses an unrecordable outgoing call", async () => {
  const fetcher = vi.fn();
  await expect(summaryUsageFetch({ from: () => ({ insert: async () => ({ error: {} }) }) } as never, fetcher, "synthetic-model", 1)("https://example.test")).rejects.toThrow("USAGE_WRITE_FAILED");
  expect(fetcher).not.toHaveBeenCalled();
});