// Onboarding pre-fill rules: first location, BAA names and providers found in an 837. Synthetic values only.
import { expect, it } from "vitest";
import { validBaaRoster } from "@/lib/baa-signature";
import {
  REGISTRY_NOT_FOUND,
  baaRosterPrefill,
  registryLocation,
  renderingProvidersFromSegments,
  splitPersonName,
} from "@/lib/npi-registry";

const hit = { ...REGISTRY_NOT_FOUND, found: true, address1: "1 Synthetic Way", city: "Austin", state: "TX", zip: "78701" };

it("the first location is pre-filled from the registry address and waits for the user to confirm", () => {
  expect(registryLocation(hit)).toEqual({
    name: "Main office",
    address1: "1 Synthetic Way",
    city: "Austin",
    state: "TX",
    zip: "78701",
    location_npi: "",
    pos_default: "11",
    mpfs_locality: "",
  });
});

it("no location is offered when the lookup failed, found nothing or has no address", () => {
  expect(registryLocation(null)).toBeNull();
  expect(registryLocation(undefined)).toBeNull();
  expect(registryLocation(REGISTRY_NOT_FOUND)).toBeNull();
  expect(registryLocation({ ...hit, address1: "" })).toBeNull();
});

it("provider names split into first and last, dropping titles and credentials", () => {
  expect(splitPersonName("Dr. Jane Smith, MD")).toEqual({ first_name: "Jane", last_name: "Smith" });
  expect(splitPersonName("Jane Q Smith PA-C")).toEqual({ first_name: "Jane", last_name: "Q Smith" });
  expect(splitPersonName("Smith")).toBeNull();
  expect(splitPersonName("Provider (NPI 1290554124)")).toBeNull(); // auto-added placeholder is never a signer name
  expect(splitPersonName(null)).toBeNull();
});

it("BAA names come from the providers and staff already entered, so nothing is typed twice", () => {
  const prefill = baaRosterPrefill(
    [
      { full_name: "Zed Nonbilling", is_billing: false, active: true },
      { full_name: "Gone Away", is_billing: true, active: false },
      { full_name: "Provider (NPI 1290554124)", is_billing: true, active: true },
      { full_name: "Dr. Jane Smith, MD", is_billing: true, active: true },
    ],
    [
      { first_name: " Sam ", last_name: "Front-Desk" },
      { first_name: "B4d", last_name: "Name" },
      { first_name: "", last_name: "Only" },
    ],
  );
  expect(prefill.provider).toEqual({ first_name: "Jane", last_name: "Smith" });
  expect(prefill.staff).toEqual([{ first_name: "Sam", last_name: "Front-Desk" }]);
  // What we pre-fill always satisfies the unchanged signing rule.
  expect(validBaaRoster({ provider: prefill.provider, staff: prefill.staff })).toBe(true);
});

it("with no providers entered the provider name stays empty and required, and staff are capped at 200", () => {
  const many = Array.from({ length: 250 }, () => ({ first_name: "Sam", last_name: "Staff" }));
  const prefill = baaRosterPrefill([], many);
  expect(prefill.provider).toBeNull();
  expect(prefill.staff).toHaveLength(200);
});

const seg = (s: string) => s.split("*");
it("rendering providers in an 837 are found once per NPI with their names", () => {
  const { rows, facilityNpi } = renderingProvidersFromSegments([
    seg("NM1*85*2*SYNTHETIC CLINIC*****XX*1999999999"),
    seg("NM1*82*1*SMITH*ALICE****XX*1111111111"),
    seg("NM1*77*2*SYNTHETIC CLINIC*****XX*4444444444"),
    seg("NM1*82*1*****XX*2222222222"), // line-level: NPI only
    seg("NM1*82*1*SMITH*ALICE****XX*1111111111"),
    seg("NM1*82*1*LEE*BOB****XX*2222222222"),
  ]);
  expect(rows).toEqual([
    { npi: "1111111111", name: "Alice Smith" },
    { npi: "2222222222", name: "Bob Lee" },
  ]);
  expect(facilityNpi).toBe("4444444444");
});

it("the practice's group NPI, organizations and malformed NPIs never become providers", () => {
  const { rows, facilityNpi } = renderingProvidersFromSegments(
    [
      seg("NM1*85*2*SYNTHETIC CLINIC*****XX*1999999999"),
      seg("NM1*82*1*CLINIC*GROUP****XX*1999999999"), // billing organization NPI
      seg("NM1*82*1*OWN*GROUP****XX*1888888888"), // the practice's saved Group NPI
      seg("NM1*82*2*SOME LAB*****XX*1777777777"), // not a person
      seg("NM1*82*1*SHORT*NPI****XX*12345"),
      seg("NM1*82*1*TAX*ID****24*1666666666"), // not an NPI qualifier
      seg("NM1*77*2*A*****XX*4444444444"),
      seg("NM1*77*2*B*****XX*5555555555"),
    ],
    "1888888888",
  );
  expect(rows).toEqual([]);
  expect(facilityNpi).toBeNull(); // two different facilities: no single location to link
});
