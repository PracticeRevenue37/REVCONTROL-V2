import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  rpc: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) },
    rpc: mocks.rpc,
    auth: { getSession: mocks.getSession },
  },
}));

import { rateLimitSeconds, shouldPollUploads, uploadAndParse, uploadLimitMessage } from "@/lib/api";
import { formatUploadLimitMessage } from "@/backend/fns/_shared/security.server";

describe("uploadAndParse queue wake safety", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mocks.upload.mockReset();
    mocks.remove.mockReset();
    mocks.rpc.mockReset();
    mocks.getSession.mockReset();
  });

  const setup = (parseResponse: () => Response) => {
    mocks.upload.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: "file-1", error: null, status: 200 });
    mocks.getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url === "/api/public/fn/parse-file") return parseResponse();
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );
    return calls;
  };

  it("calls parse-file once when the background queue returns queued", async () => {
    const calls = setup(
      () => new Response(JSON.stringify({ status: "queued" }), { status: 200 }),
    );
    const file = new File(["a,b\n1,2\n"], "sample.csv", { type: "text/csv" });
    await expect(uploadAndParse("org-1", file, "auto", "batch-1")).resolves.toBe("file-1");
    expect(calls.filter((u) => u === "/api/public/fn/parse-file")).toHaveLength(1);
  });

  it("does not swallow HTTP 429 or loop retries against parse-file", async () => {
    const calls = setup(
      () =>
        new Response(
          JSON.stringify({
            error: "Upload limit reached, try again in 33 minutes",
            retry_after_seconds: 1980,
          }),
          { status: 429, headers: { "Retry-After": "1980" } },
        ),
    );
    const file = new File(["a,b\n1,2\n"], "sample.csv", { type: "text/csv" });
    let caught: unknown;
    try {
      await uploadAndParse("org-1", file, "auto", "batch-1");
    } catch (e) {
      caught = e;
    }
    expect((caught as Error)?.message).toBe("Upload limit reached, try again in 33 minutes");
    expect(rateLimitSeconds(caught)).toBe(1980);
    expect(calls.filter((u) => u === "/api/public/fn/parse-file")).toHaveLength(1);
  });

  it("formats generic 429 responses on parse-file using Retry-After minutes", async () => {
    setup(
      () =>
        new Response(JSON.stringify({ error: "Please try again later." }), {
          status: 429,
          headers: { "Retry-After": "720" },
        }),
    );
    const file = new File(["a,b\n1,2\n"], "sample.csv", { type: "text/csv" });
    await expect(uploadAndParse("org-1", file, "auto", "batch-1")).rejects.toThrow(
      "Upload limit reached, try again in 12 minutes",
    );
    expect(uploadLimitMessage(60)).toBe("Upload limit reached, try again in 1 minute");
    expect(formatUploadLimitMessage(901)).toBe("Upload limit reached, try again in 16 minutes");
  });

  it("stops polling once all files have failed and while backed off on 429", () => {
    expect(shouldPollUploads([{ status: "failed", error: { message: "bad" } }], 0, false)).toBe(false);
    expect(shouldPollUploads([{ status: "parsed" }], 0, false)).toBe(false);
    expect(shouldPollUploads([{ status: "needs_mapping" }], 0, false)).toBe(false);
    expect(shouldPollUploads([{ status: "uploaded", error: { message: "err" } }], 0, false)).toBe(false);
    expect(shouldPollUploads([{ status: "uploaded", error: null }], 0, false)).toBe(true);
    expect(shouldPollUploads([{ status: "parsing" }], 0, false)).toBe(true);
    expect(shouldPollUploads([{ status: "parsing" }], 1, true)).toBe(false);
  });
});