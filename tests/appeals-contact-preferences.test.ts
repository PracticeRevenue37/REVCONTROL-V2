import { expect, it } from "vitest";
import { loadPayerAddresses, savePayerAddresses, locationMailingAddress } from "@/lib/appeals/contact-preferences";
import { payerRecipient } from "@/lib/appeals/correspondence";
function storage() {
  const rows = new Map<string, string>();
  return { getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => { rows.set(k, v); } };
}
it("builds an editable mailing suggestion from existing location fields", () => {
  expect(locationMailingAddress({ id: "one", name: "Example", address1: "123 Synthetic Way", city: "Testville", state: "NY", zip: "10001" })).toBe("123 Synthetic Way\nTestville, NY 10001");
});
it("isolates saved addresses by account, practice and exact payer", () => {
  const s = storage();
  expect(savePayerAddresses(s, "user-a", "org-a", { Medicare: "456 Synthetic Way\nTestville, NY 10001" })).toBe(true);
  expect(loadPayerAddresses(s, "user-a", "org-a")).toEqual({ Medicare: "456 Synthetic Way\nTestville, NY 10001" });
  expect(loadPayerAddresses(s, "user-b", "org-a")).toEqual({});
  expect(loadPayerAddresses(s, "user-a", "org-b")).toEqual({});
  expect(loadPayerAddresses(s, "user-a", "org-a").medicare).toBeUndefined();
});
it("preserves other payers and refuses invalid contact content", () => {
  const s = storage();
  savePayerAddresses(s, "u", "o", { Medicare: "123 Example Way\nTestville, NY 10001" });
  savePayerAddresses(s, "u", "o", { Aetna: "456 Example Way\nAlbany, NY 12201", Bad: "{{PATIENT_NAME}}" });
  expect(loadPayerAddresses(s, "u", "o")).toEqual({ Medicare: "123 Example Way\nTestville, NY 10001", Aetna: "456 Example Way\nAlbany, NY 12201" });
});
it("handles malformed and unavailable browser storage", () => {
  expect(loadPayerAddresses({ getItem: () => "broken" }, "u", "o")).toEqual({});
  expect(savePayerAddresses({ getItem: () => null, setItem: () => { throw new Error("blocked"); } }, "u", "o", {})).toBe(false);
});
it("does not repeat payer and department already present in a pasted address", () => {
  const address = "Medicare / Appeals Department\n123 Example Way\nTestville, NY 10001";
  expect(payerRecipient("Medicare", address)).toBe(address);
});
it("retains street lines and adds only missing recipient headings", () => {
  expect(payerRecipient("Medicare", "Medicare\n123 Example Way")).toBe("Appeals Department\nMedicare\n123 Example Way");
  expect(payerRecipient("Medicare", "123 Medicare Avenue")).toBe("To: Medicare\nAppeals Department\n123 Medicare Avenue");
});