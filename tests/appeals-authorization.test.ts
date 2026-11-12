import { expect, it } from "vitest";
import {
  authorizationTemplate,
  ambiguousAuthorization,
  isAuthorizationBasis,
} from "@/lib/appeals/authorization";
import { TEMPLATES } from "@/lib/appeals/letters";

it("accepts only the three explicit authorization choices", () => {
  expect(["obtained", "urgent", "neither"].every(isAuthorizationBasis)).toBe(true);
  expect(isAuthorizationBasis("both")).toBe(false);
  expect(isAuthorizationBasis(undefined)).toBe(false);
});
it("obtained basis asserts no urgent-service fact", () => {
  const text = authorizationTemplate("obtained");
  expect(text).toContain("authorization was obtained before");
  expect(text).not.toContain("service was urgent");
});
it("urgent basis asserts no prior-authorization fact", () => {
  const text = authorizationTemplate("urgent");
  expect(text).toContain("service was urgent");
  expect(text).not.toContain("authorization was obtained before");
});
it("neither basis makes neither unsupported fact claim", () => {
  const text = authorizationTemplate("neither");
  expect(text).not.toContain("authorization was obtained before");
  expect(text).not.toContain("service was urgent");
});
it("identifies legacy combined facts without rejecting any confirmed basis", () => {
  expect(
    ambiguousAuthorization("Authorization was obtained before service or the service was urgent."),
  ).toBe(true);
  for (const basis of ["obtained", "urgent", "neither"] as const)
    expect(ambiguousAuthorization(authorizationTemplate(basis))).toBe(false);
});
