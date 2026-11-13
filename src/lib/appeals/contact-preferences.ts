import { correspondenceValid } from "./correspondence";

export type MailingLocation = {
  id: string;
  name: string | null;
  address1: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
};

export function locationMailingAddress(location: MailingLocation) {
  return [location.address1, [location.city, [location.state, location.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join("\n");
}

function validAddress(payer: string, address: unknown): address is string {
  return correspondenceValid({ payer, payer_address: address, practice_address: "Synthetic address", practice_phone: "2125550100", letter_date: "2026-11-13" });
}

const key = (user: string, org: string) => `revlens:appeal-contacts:v1:${user}:${org}`;

export function loadPayerAddresses(storage: Pick<Storage, "getItem">, user: string, org: string): Record<string, string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(key(user, org)) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([payer, address]) => validAddress(payer, address)));
  } catch { return {}; }
}

export function savePayerAddresses(storage: Pick<Storage, "getItem" | "setItem">, user: string, org: string, addresses: Record<string, string>) {
  try {
    const safe = Object.fromEntries(Object.entries(addresses).filter(([payer, address]) => validAddress(payer, address)));
    storage.setItem(key(user, org), JSON.stringify({ ...loadPayerAddresses(storage, user, org), ...safe }));
    return true;
  } catch { return false; }
}