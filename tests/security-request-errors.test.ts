import { afterEach, expect, it, vi } from "vitest";
vi.mock("../src/lib/supabase", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }) } },
}));
import { securityRequest } from "../src/lib/security-client";
afterEach(() => vi.unstubAllGlobals());
it("keeps a verification refusal's HTTP code distinct from a later setting RPC error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({ error: "Please verify your identity again." }, { status: 403 }),
    ),
  );
  await expect(securityRequest("step-up")).rejects.toMatchObject({
    code: "HTTP_403",
    stage: "response",
    message: "Please verify your identity again.",
  });
});
