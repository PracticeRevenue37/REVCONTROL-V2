import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), session: vi.fn(), fetch: vi.fn() }));
vi.mock("../src/lib/supabase", () => ({
  supabase: { rpc: m.rpc, auth: { getSession: m.session } },
}));
vi.mock("../src/lib/security-client", () => ({ ensureStepUp: vi.fn(), securityRequest: vi.fn() }));
import { errorText, invoke, rpc, storageUploadError } from "../src/lib/api";
import { ensureStepUp } from "../src/lib/security-client";
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(ensureStepUp).mockResolvedValue(undefined);
  m.session.mockResolvedValue({ data: { session: { access_token: "synthetic-only" } } });
  m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", m.fetch);
});
it("retention saves 90 only after one fresh authenticator challenge", async () => {
  m.rpc.mockResolvedValue({ data: null, error: null });
  await rpc(
    "admin_set_setting",
    { p_key: "retention.prospect_days", p_value: 90 },
    { authenticatorOnly: true },
  );
  expect(ensureStepUp).toHaveBeenCalledTimes(1);
  expect(ensureStepUp).toHaveBeenCalledWith({ authenticatorOnly: true });
  expect(m.rpc).toHaveBeenCalledWith("admin_set_setting", {
    p_key: "retention.prospect_days",
    p_value: 90,
  });
  expect(vi.mocked(ensureStepUp).mock.invocationCallOrder[0]).toBeLessThan(
    m.rpc.mock.invocationCallOrder[0],
  );
});
it("cancelled retention verification never writes a setting", async () => {
  vi.mocked(ensureStepUp).mockRejectedValueOnce(new Error("Verification cancelled."));
  await expect(
    rpc(
      "admin_set_setting",
      { p_key: "retention.prospect_days", p_value: 90 },
      { authenticatorOnly: true },
    ),
  ).rejects.toThrow("Verification cancelled.");
  expect(m.rpc).not.toHaveBeenCalled();
});
it("engine setting saves its unchanged value after one authenticator verification", async () => {
  let stored = 3;
  m.rpc.mockImplementation(async (_fn, args) => {
    stored = args.p_value;
    return { data: null, error: null };
  });
  await rpc(
    "admin_set_setting",
    { p_key: "cost.token_price_input_per_mtok", p_value: stored },
    { authenticatorOnly: true },
  );
  expect(ensureStepUp).toHaveBeenCalledTimes(1);
  expect(ensureStepUp).toHaveBeenCalledWith({ authenticatorOnly: true });
  expect(m.rpc).toHaveBeenCalledWith("admin_set_setting", {
    p_key: "cost.token_price_input_per_mtok",
    p_value: 3,
  });
  expect(stored).toBe(3);
});
it("retention preserves a server identity refusal code without private text", async () => {
  m.rpc.mockResolvedValue({ error: { code: "42501", message: "synthetic-private" } });
  await expect(
    rpc("admin_set_setting", { p_key: "retention.prospect_days", p_value: 90 }),
  ).rejects.toMatchObject({
    code: "42501",
    message: "Please verify your identity again or try again later.",
  });
});
it("expired RPC sessions show sign-in remedy without reporting server errors", async () => {
  m.rpc.mockResolvedValue({ error: { code: "PGRST301", message: "synthetic-private" } });
  await expect(rpc("onboarding_status")).rejects.toMatchObject({
    message: "Please sign in again",
    code: "PGRST301",
    stage: "rpc",
  });
  expect(m.fetch).not.toHaveBeenCalled();
});
it.each(["retention.prospect_days", "recovery.full_payment_pct"])(
  "%s saves through the installed setting RPC after exactly one verification",
  async (key) => {
    m.rpc.mockImplementation(async () => {
      expect(ensureStepUp).toHaveBeenCalledTimes(1);
      return { data: null, error: null };
    });
    await rpc("admin_set_setting", { p_key: key, p_value: 90 });
    expect(m.rpc).toHaveBeenCalledTimes(1);
    expect(m.rpc).toHaveBeenCalledWith("admin_set_setting", { p_key: key, p_value: 90 });
  },
);
it("reviewed settings retain the reason and require a fresh challenge", async () => {
  m.rpc.mockResolvedValue({ data: null, error: null });
  await rpc(
    "admin_set_setting_reviewed",
    { p_key: "retention.days_after_release", p_value: 90, p_reason: "Approved policy" },
    { authenticatorOnly: true },
  );
  expect(ensureStepUp).toHaveBeenCalledTimes(1);
  expect(ensureStepUp).toHaveBeenCalledWith({ authenticatorOnly: true });
  expect(m.rpc).toHaveBeenCalledWith("admin_set_setting_reviewed", {
    p_key: "retention.days_after_release",
    p_value: 90,
    p_reason: "Approved policy",
  });
});
it("database failures retain code/stage without serializing private messages", async () => {
  m.rpc.mockResolvedValue({ error: { code: "08006", message: "synthetic-private" } });
  await expect(rpc("onboarding_status")).rejects.toMatchObject({ code: "08006", stage: "rpc" });
  await Promise.resolve();
  expect(JSON.parse(m.fetch.mock.calls[0][1].body)).toEqual({
    source: "rpc",
    fn: "onboarding_status",
    code: "08006",
    stage: "rpc",
  });
});
it("prompt activation retains the fixed certification refusal, reporting codes only", async () => {
  const message = "Regression required: E/M 90% and procedures 95%, complete current fixture";
  m.rpc.mockResolvedValue({ error: { code: "P0001", message } });
  await expect(rpc("admin_activate_prompt", { p_id: "synthetic-v4" })).rejects.toMatchObject({ message, code: "P0001" });
  await Promise.resolve();
  expect(JSON.parse(m.fetch.mock.calls[0][1].body)).toEqual({ source: "rpc", fn: "admin_activate_prompt", code: "P0001", stage: "rpc" });
});
it("prompt activation never exposes arbitrary database text", async () => {
  m.rpc.mockResolvedValue({ error: { code: "P0001", message: "synthetic-private" } });
  await expect(rpc("admin_activate_prompt", { p_id: "synthetic-v4" })).rejects.toThrow("Could not complete this request. Please try again.");
});
it("other calls cannot expose even an allowlisted prompt refusal", async () => {
  m.rpc.mockResolvedValue({ error: { code: "P0001", message: "Create a new prompt version instead of editing" } });
  await expect(rpc("onboarding_status")).rejects.toThrow("Could not complete this request. Please try again.");
});

it("Appeals preserves the fixed refusal through the screen error handler and logs codes only", async () => {
  const message = "Letter wording may not contain numbers";
  m.fetch.mockResolvedValueOnce(Response.json({ error: message }, { status: 400 }));
  let caught: unknown;
  try {
    await invoke("appeals", { action: "generate", appeal_id: "synthetic-only" });
  } catch (error) {
    caught = error;
  }
  expect(errorText(caught)).toBe(message);
  await Promise.resolve();
  expect(JSON.parse(m.fetch.mock.calls[1][1].body)).toEqual({
    source: "service", fn: "appeals", code: "HTTP_400", stage: "response",
  });
});

it("upload RPCs retain fixed plain-language refusals while masking arbitrary text", async () => {
  m.rpc.mockResolvedValueOnce({
    error: { code: "P0001", message: "Only practice users can upload files" },
  });
  await expect(rpc("start_upload_batch", { p_files: 1, p_bytes: 100 })).rejects.toMatchObject({
    code: "P0001",
    message: "Only practice users can upload files",
  });
  m.rpc.mockResolvedValueOnce({
    error: { code: "P0001", message: "synthetic-private-detail" },
  });
  await expect(rpc("start_upload_batch", { p_files: 1, p_bytes: 100 })).rejects.toThrow(
    "Could not complete this request. Please try again.",
  );
  m.rpc.mockResolvedValueOnce({
    error: {
      code: "P0001",
      message: "You can upload up to 100 files at a time. Split the rest into another upload.",
    },
  });
  await expect(rpc("start_upload_batch", { p_files: 101, p_bytes: 100 })).rejects.toThrow(
    "You can upload up to 100 files at a time. Split the rest into another upload.",
  );
  expect(storageUploadError({ message: "new row violates row-level security policy" })).toBe(
    "Upload unavailable. Check the BAA and practice upload permissions.",
  );
});
