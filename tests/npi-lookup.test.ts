// Group NPI registry lookup: pre-fills when found, and never blocks setup on any failure. No real network.
import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ auth: vi.fn(), rate: vi.fn(), fetch: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: f.auth,
  takeRate: f.rate,
}));
import { getHandler } from "@/backend/fns/npi-lookup.server";
import { mapNppes, specialtyFromTaxonomy } from "@/lib/npi-registry";

const NPI = "1290554124"; // synthetic, check-digit valid
const registryHit = {
  result_count: 1,
  results: [
    {
      basic: { organization_name: "SYNTHETIC SKIN CLINIC" },
      taxonomies: [
        { primary: false, desc: "Clinic/Center" },
        { primary: true, desc: "Dermatology" },
      ],
      addresses: [
        { address_purpose: "MAILING", address_1: "PO BOX 1", city: "ELSEWHERE", state: "TX", postal_code: "750010000" },
        { address_purpose: "LOCATION", address_1: "1 SYNTHETIC WAY", address_2: "STE 2", city: "AUSTIN", state: "tx", postal_code: "787011234" },
      ],
    },
  ],
};
const call = async (body: unknown) => {
  const res = await getHandler()(
    new Request("https://example.test/api/public/fn/npi-lookup", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", f.fetch);
  f.auth.mockResolvedValue({ ctx: { org_id: "org-1", role: "practice_owner" }, user: { id: "u1" } });
  f.rate.mockResolvedValue(true);
  f.fetch.mockResolvedValue(Response.json(registryHit));
});

it("a found Group NPI returns the practice-location address and a mapped specialty", async () => {
  const r = await call({ npi: NPI });
  expect(r.status).toBe(200);
  expect(r.body).toEqual({
    found: true,
    name: "SYNTHETIC SKIN CLINIC",
    address1: "1 SYNTHETIC WAY, STE 2",
    city: "AUSTIN",
    state: "TX",
    zip: "78701-1234",
    taxonomy: "Dermatology",
    specialty: "Dermatology",
  });
  expect(f.fetch).toHaveBeenCalledTimes(1);
  expect(String(f.fetch.mock.calls[0]?.[0])).toBe(
    `https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${NPI}`,
  );
});

it("an NPI the registry does not know (test NPIs) answers not found, not an error", async () => {
  f.fetch.mockResolvedValue(Response.json({ result_count: 0, results: [] }));
  const r = await call({ npi: NPI });
  expect(r.status).toBe(200);
  expect(r.body["found"]).toBe(false);
});

it("a timeout, a network failure or a registry error never blocks: not found", async () => {
  f.fetch.mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"));
  expect((await call({ npi: NPI })).body["found"]).toBe(false);
  f.fetch.mockResolvedValueOnce(new Response("down", { status: 503 }));
  expect((await call({ npi: NPI })).body["found"]).toBe(false);
  f.fetch.mockResolvedValueOnce(new Response("<html>not json</html>"));
  const r = await call({ npi: NPI });
  expect(r.status).toBe(200);
  expect(r.body["found"]).toBe(false);
});

it("an invalid NPI or missing body is never sent to the registry", async () => {
  for (const body of [{ npi: "1234567890" }, { npi: "12345" }, { npi: 1290554124 }, {}, "x"]) {
    expect((await call(body)).body["found"]).toBe(false);
  }
  expect(f.fetch).not.toHaveBeenCalled();
});

it("only signed-in practice users may look up; staff and anonymous are refused", async () => {
  f.auth.mockResolvedValueOnce(null);
  expect((await call({ npi: NPI })).status).toBe(403);
  f.auth.mockResolvedValueOnce({ ctx: { org_id: "org-1", role: "sales" }, user: { id: "u2" } });
  expect((await call({ npi: NPI })).status).toBe(403);
  expect(f.fetch).not.toHaveBeenCalled();
});

it("past the hourly limit the lookup quietly answers not found without calling the registry", async () => {
  f.rate.mockResolvedValue(false);
  const r = await call({ npi: NPI });
  expect(r.status).toBe(200);
  expect(r.body["found"]).toBe(false);
  expect(f.fetch).not.toHaveBeenCalled();
});

it("registry mapping tolerates odd shapes and only suggests a specialty that maps cleanly", () => {
  for (const odd of [null, undefined, "text", 5, {}, { results: "x" }, { results: [null] }])
    expect(mapNppes(odd).found).toBe(false);
  expect(mapNppes({ results: [{}] })).toMatchObject({ found: true, address1: "", specialty: null });
  expect(specialtyFromTaxonomy("Family Medicine")).toBe("Family medicine");
  expect(specialtyFromTaxonomy("Clinic/Center, Multi-Specialty")).toBeNull();
  expect(specialtyFromTaxonomy("")).toBeNull();
});
