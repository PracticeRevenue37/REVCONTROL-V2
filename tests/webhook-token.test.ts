import { describe, expect, it } from "vitest";
import { LEGACY_QUERY_UNTIL, webhookTokenOk } from "@/lib/webhook-token";

const url = "https://example.invalid/api/public/fn/booking-webhook";
const before = LEGACY_QUERY_UNTIL - 1000;
const after = LEGACY_QUERY_UNTIL + 1000;

describe("booking webhook token", () => {
  it("accepts the secret in the X-Webhook-Token header", async () => {
    expect(
      await webhookTokenOk(
        new Request(url, { headers: { "x-webhook-token": "s3cret" } }),
        "s3cret",
        after,
      ),
    ).toBe(true);
  });
  it("rejects a wrong header even when the query token is right", async () => {
    expect(
      await webhookTokenOk(
        new Request(`${url}?token=s3cret`, { headers: { "x-webhook-token": "nope" } }),
        "s3cret",
        before,
      ),
    ).toBe(false);
  });
  it("accepts ?token= only until 11 Nov 2026 15:00 UTC", async () => {
    expect(await webhookTokenOk(new Request(`${url}?token=s3cret`), "s3cret", before)).toBe(true);
    expect(await webhookTokenOk(new Request(`${url}?token=s3cret`), "s3cret", after)).toBe(false);
  });
  it("fails closed when the secret is not set", async () => {
    expect(
      await webhookTokenOk(
        new Request(url, { headers: { "x-webhook-token": "" } }),
        undefined,
        before,
      ),
    ).toBe(false);
  });
});
