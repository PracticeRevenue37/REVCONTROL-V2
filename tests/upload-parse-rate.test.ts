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

import { uploadAndParse } from "@/lib/api";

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
      () => new Response(JSON.stringify({ error: "Please try again later." }), { status: 429 }),
    );
    const file = new File(["a,b\n1,2\n"], "sample.csv", { type: "text/csv" });
    await expect(uploadAndParse("org-1", file, "auto", "batch-1")).rejects.toThrow(
      "Please try again later.",
    );
    expect(calls.filter((u) => u === "/api/public/fn/parse-file")).toHaveLength(1);
  });
});