import { describe, expect, it } from "vitest";
import { normalizeBaaSignature } from "../src/lib/baa-signature";

describe("BAA electronic signature", () => {
  it("accepts the signer's full name without /s/ and stores standard /s/ form", () => {
    expect(normalizeBaaSignature("Synthetic Owner", "Synthetic Owner")).toBe("/s/ Synthetic Owner");
  });
  it("accepts a space after /s/ and keeps standard storage", () => {
    expect(normalizeBaaSignature("/s/ Synthetic Owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("accepts no space after /s/ and adds the standard space", () => {
    expect(normalizeBaaSignature("/s/Synthetic Owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("ignores case in the prefix and name while preserving the signer spelling", () => {
    expect(normalizeBaaSignature(" /S/sYnThEtIc OwNeR ", " Synthetic Owner ")).toBe(
      "/s/ Synthetic Owner",
    );
    expect(normalizeBaaSignature("synthetic   owner", "Synthetic Owner")).toBe(
      "/s/ Synthetic Owner",
    );
  });
  it("rejects a different, empty, or partial name", () => {
    for (const signature of [
      "/s/ Another Owner",
      "Another Owner",
      "/s/",
      "   ",
      "Synthetic",
      "/s/Synthetic Owner Jr",
    ])
      expect(normalizeBaaSignature(signature, "Synthetic Owner")).toBeNull();
    expect(normalizeBaaSignature("/s/Synthetic Owner", "")).toBeNull();
  });
});
