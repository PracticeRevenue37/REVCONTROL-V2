import { it, expect } from "vitest";
import { headlineTotal } from "../src/lib/headline";
it("headline equals the sum of rounded areas", () =>
  expect(headlineTotal({ usd: 23262, buckets: { a: 7987.6, b: 15275.4 } })).toBe(7988 + 15275));
it("falls back to stored headline without areas", () =>
  expect(headlineTotal({ usd: 500, buckets: {} })).toBe(500));
