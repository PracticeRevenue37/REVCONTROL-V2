import { expect, it } from "vitest";
import { fixedCallCode, sessionRefusal } from "../src/lib/call-errors";
it("retains SQLSTATE and API fixed codes, never arbitrary provider text", () => {
  expect(fixedCallCode({ code: "42501" }, "RPC_UNCODED")).toBe("42501");
  expect(fixedCallCode({ code: "PGRST301" }, "RPC_UNCODED")).toBe("PGRST301");
  expect(fixedCallCode({ code: "patient-private-provider-text" }, "RPC_UNCODED")).toBe(
    "RPC_UNCODED",
  );
});
it("session expiry is distinct from tenant/step-up denial", () => {
  expect(sessionRefusal({ code: "PGRST301" })).toBe(true);
  expect(sessionRefusal({ status: 401 })).toBe(true);
  expect(sessionRefusal({ code: "42501" })).toBe(false);
});
