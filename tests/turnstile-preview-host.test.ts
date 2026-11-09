import { describe, it, expect } from "vitest";
import { isPreviewHost } from "@/lib/turnstile-keys";
describe("preview hosts use Turnstile test keys", () => {
  it("previews match", () => {
    for (const h of [
      "preview--rcm-audit.lovable.app",
      "id-preview--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app",
      "id-preview-6--abc.lovable.app",
      "abc.lovableproject.com",
    ])
      expect(isPreviewHost(h)).toBe(true);
  });
  it("live site and look-alikes keep real keys", () => {
    for (const h of [
      "rcm-audit.lovable.app",
      "preview--rcm-audit.lovable.app.evil.com",
      "project--abc.lovable.app",
      "preview--x.example.com",
    ])
      expect(isPreviewHost(h)).toBe(false);
  });
});
