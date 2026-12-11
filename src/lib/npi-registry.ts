// Pure helpers for onboarding pre-fill: NPPES registry mapping, first location, BAA names and
// rendering providers in an 837. No network and no database here, so server, screens and tests share them.
import { SPECIALTIES } from "@/lib/constants";
import type { BaaRosterName } from "@/lib/baa-signature";

export type RegistryPractice = {
  found: boolean;
  name: string;
  address1: string;
  city: string;
  state: string;
  zip: string;
  taxonomy: string;
  /** One of our specialties, only when the registry taxonomy maps cleanly. */
  specialty: string | null;
};

export const REGISTRY_NOT_FOUND: RegistryPractice = {
  found: false,
  name: "",
  address1: "",
  city: "",
  state: "",
  zip: "",
  taxonomy: "",
  specialty: null,
};

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Longest of our specialty names contained in the registry taxonomy text; null when none fits. */
export function specialtyFromTaxonomy(desc: string | null | undefined): string | null {
  const d = (desc ?? "").toLowerCase();
  if (!d) return null;
  let best: string | null = null;
  let bestLength = 0;
  for (const s of SPECIALTIES as readonly string[]) {
    const key = (s.split(/ & | \/ | \(/)[0] ?? "").trim().toLowerCase();
    if (key.length > bestLength && d.includes(key)) {
      best = s;
      bestLength = key.length;
    }
  }
  return best;
}

/** NPPES API v2.1 response -> the few public fields we show. Never throws on odd input. */
export function mapNppes(json: unknown): RegistryPractice {
  const results = (json as { results?: unknown } | null | undefined)?.results;
  const r = Array.isArray(results) ? (results[0] as Record<string, unknown> | undefined) : undefined;
  if (!r || typeof r !== "object") return REGISTRY_NOT_FOUND;
  const basic = (r["basic"] ?? {}) as Record<string, unknown>;
  const addresses = (Array.isArray(r["addresses"]) ? r["addresses"] : []) as Record<string, unknown>[];
  const taxonomies = (Array.isArray(r["taxonomies"]) ? r["taxonomies"] : []) as Record<string, unknown>[];
  const a = addresses.find((x) => x?.["address_purpose"] === "LOCATION") ?? addresses[0] ?? {};
  const t = taxonomies.find((x) => x?.["primary"] === true) ?? taxonomies[0] ?? {};
  const digits = text(a["postal_code"], 10).replace(/\D/g, "");
  const taxonomy = text(t["desc"]);
  return {
    found: true,
    name:
      text(basic["organization_name"]) ||
      [text(basic["first_name"]), text(basic["last_name"])].filter(Boolean).join(" "),
    address1: [text(a["address_1"]), text(a["address_2"])].filter(Boolean).join(", "),
    city: text(a["city"], 100),
    state: text(a["state"], 2).toUpperCase(),
    zip: digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5, 9)}` : digits,
    taxonomy,
    specialty: specialtyFromTaxonomy(taxonomy),
  };
}

/** First location offered for confirmation; null when the registry gave no usable address. */
export function registryLocation(r: RegistryPractice | null | undefined) {
  if (!r?.found || !r.address1 || !r.city) return null;
  return {
    name: "Main office",
    address1: r.address1,
    city: r.city,
    state: r.state,
    zip: r.zip,
    location_npi: "",
    pos_default: "11",
    mpfs_locality: "",
  };
}

// Same rule as the BAA roster contract (validBaaRoster): letters required, no digits or control characters.
const nameOk = (n: string) =>
  n.length >= 1 && n.length <= 100 && /\p{L}/u.test(n) && !/[\p{N}\p{Cc}]/u.test(n);

/** "Dr. Jane Q Smith, MD" -> { first_name: "Jane", last_name: "Q Smith" }; null when it cannot be split safely. */
export function splitPersonName(full: string | null | undefined): BaaRosterName | null {
  const base = ((full ?? "").split(",")[0] ?? "")
    .replace(/^\s*(dr|doctor)\.?\s+/i, "")
    .replace(/\s+(md|do|pa-c|pa|np|fnp|aprn|crna|dpm|dds|dmd|phd)\.?\s*$/i, "")
    .trim()
    .replace(/\s+/g, " ");
  const parts = base.split(" ");
  if (parts.length < 2) return null;
  const first_name = parts[0] ?? "";
  const last_name = parts.slice(1).join(" ");
  return nameOk(first_name) && nameOk(last_name) ? { first_name, last_name } : null;
}

/** BAA names from what the practice already entered: first usable provider (billing first) and saved staff. */
export function baaRosterPrefill(
  providers: { full_name: string | null; active?: boolean | null; is_billing?: boolean | null }[],
  staff: { first_name: string | null; last_name: string | null }[],
): { provider: BaaRosterName | null; staff: BaaRosterName[] } {
  const ordered = providers
    .filter((p) => p.active !== false)
    .sort((x, y) => Number(y.is_billing !== false) - Number(x.is_billing !== false));
  let provider: BaaRosterName | null = null;
  for (const p of ordered) {
    provider = splitPersonName(p.full_name);
    if (provider) break;
  }
  return {
    provider,
    staff: staff
      .map((s) => ({ first_name: (s.first_name ?? "").trim(), last_name: (s.last_name ?? "").trim() }))
      .filter((s) => nameOk(s.first_name) && nameOk(s.last_name))
      .slice(0, 200),
  };
}

const titleCase = (s: string) =>
  s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s;

/**
 * Rendering providers named in an 837 (NM1*82, person, NPI qualifier XX), one per NPI.
 * The practice's own group NPI and organization billing NPIs are never returned.
 */
export function renderingProvidersFromSegments(
  segments: readonly (readonly string[])[],
  groupNpi?: string | null,
): { rows: { npi: string; name: string }[]; facilityNpi: string | null } {
  const organizationNpis = new Set<string>(groupNpi?.trim() ? [groupNpi.trim()] : []);
  const found = new Map<string, string>();
  const facilities = new Set<string>();
  for (const s of segments) {
    if (s[0] !== "NM1" || s[8] !== "XX") continue;
    const npi = (s[9] ?? "").trim();
    if (!/^\d{10}$/.test(npi)) continue;
    if (s[1] === "85" && s[2] === "2") organizationNpis.add(npi);
    else if (s[1] === "77") facilities.add(npi);
    else if (s[1] === "82" && s[2] === "1") {
      const name = [s[4], s[3]].map((x) => titleCase((x ?? "").trim())).filter(Boolean).join(" ");
      if (!found.get(npi)) found.set(npi, name);
    }
  }
  const [onlyFacility] = [...facilities];
  return {
    rows: [...found]
      .filter(([npi]) => !organizationNpis.has(npi))
      .slice(0, 500)
      .map(([npi, name]) => ({ npi, name })),
    facilityNpi: facilities.size === 1 && onlyFacility ? onlyFacility : null,
  };
}
