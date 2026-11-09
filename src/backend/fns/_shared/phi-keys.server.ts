// PHI encryption keys with ids so keys can be rotated (PRD 13.2).
// PHI_KEY      = current key material, PHI_KEY_ID = its id (default "k1").
// PHI_KEYS_PREVIOUS = optional JSON {"k1":"<old key material>"} kept until re-encryption finishes.
// Ciphertext format is unchanged: bytea hex "\x" + iv(12) + AES-256-GCM ciphertext.
// Never log plaintext, key material or ciphertext from this module.

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/.{2}/g) ?? [], (x) => parseInt(x, 16));
const cache = new Map<string, CryptoKey>();

export const currentKeyId = () => (process.env["PHI_KEY_ID"] || "k1").trim();

function previousKeys(): Record<string, string> {
  try {
    const v = JSON.parse(process.env["PHI_KEYS_PREVIOUS"] || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function material(id: string): string | null {
  if (id === currentKeyId()) return process.env["PHI_KEY"] || null;
  const prev = previousKeys()[id];
  return typeof prev === "string" && prev ? prev : null;
}

/** Key ids that can currently decrypt (current first). */
export const knownKeyIds = () => [
  currentKeyId(),
  ...Object.keys(previousKeys()).filter((k) => k !== currentKeyId()),
];

async function keyFor(id: string): Promise<CryptoKey> {
  const hit = cache.get(id);
  if (hit) return hit;
  const m = material(id);
  if (!m) throw new Error("PHI_KEY_UNAVAILABLE");
  const raw = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m)));
  const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  cache.set(id, k);
  return k;
}

/** Encrypt with the current key. Store `currentKeyId()` in the row's phi_key_id. */
export async function encryptWithCurrent(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await keyFor(currentKeyId()),
      new TextEncoder().encode(plain),
    ),
  );
  return "\\x" + toHex(iv) + toHex(ct);
}

/** Decrypt with the row's key id; without one, try every known key. */
export async function decryptWithKey(
  v: string | null | undefined,
  keyId?: string | null,
): Promise<string> {
  if (!v) return "";
  const b = fromHex(v.replace(/^\\x/, ""));
  const ids = keyId ? [keyId] : knownKeyIds();
  for (const id of ids) {
    try {
      return new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: b.slice(0, 12) },
          await keyFor(id),
          b.slice(12),
        ),
      );
    } catch {
      /* try next key */
    }
  }
  throw new Error("PHI_DECRYPT_FAILED");
}

export function _resetKeyCache() {
  cache.clear();
}
