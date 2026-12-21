import { expect, it } from "vitest";
import { baaRosterMessage, mergeStaffPrefill } from "@/lib/baa-signature";
const p = { first_name: "Synthetic", last_name: "Provider" };
const s = [{ first_name: "Synthetic", last_name: "Staff" }];
it("ticked + zero staff has no message", () => expect(baaRosterMessage({ provider: p, staff: [] }, true)).toBeNull());
it("unticked + zero staff asks for staff or the tick", () => expect(baaRosterMessage({ provider: p, staff: [] }, false)).toMatch(/staff signer.*tick/i));
it("blank provider names the provider only", () => {
  const m = baaRosterMessage({ provider: { first_name: "", last_name: "" }, staff: [] }, true);
  expect(m).toMatch(/provider/i); expect(m).not.toMatch(/staff/i);
});
it("incomplete staff entry names staff", () => expect(baaRosterMessage({ provider: p, staff: [{ first_name: "A", last_name: "" }] }, false)).toMatch(/staff signer/i));
it("ticked with staff entries is invalid", () => expect(baaRosterMessage({ provider: p, staff: s }, true)).toBeTruthy());
it("valid staff, unticked, has no message", () => expect(baaRosterMessage({ provider: p, staff: s }, false)).toBeNull());
it("late prefill never refills staff while ticked", () => {
  expect(mergeStaffPrefill([], s, true)).toEqual([]);
  expect(mergeStaffPrefill([], s, false)).toEqual(s);
  expect(mergeStaffPrefill(s, [], false)).toEqual(s);
});
