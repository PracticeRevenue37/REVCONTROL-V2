import { describe, expect, it } from "vitest";
import { uploadContentHash } from "../src/lib/upload-checks";

describe("upload content identity", () => {
  const bytes = (value: string) => new TextEncoder().encode(value).buffer;
  it("same bytes in differently named ZIP members have the same content identity", async () => {
    expect(await uploadContentHash(bytes("claim,cpt\nTS1001,99213"))).toBe(
      await uploadContentHash(bytes("claim,cpt\nTS1001,99213")),
    );
  });
  it("different bytes with the same filename must not be skipped", async () => {
    expect(await uploadContentHash(bytes("claim,cpt\nTS1001,99213"))).not.toBe(
      await uploadContentHash(bytes("claim,cpt\nTS1001,99214")),
    );
  });
  it("uses the standard SHA-256 digest", async () => {
    expect(await uploadContentHash(bytes("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
