import { expect, it } from "vitest";
import { PRODUCT_FLAGS, productFlagDefaultOn } from "../src/lib/product-operations";

it("only chart_review_ai defaults ON when its saved row is missing", () => {
  expect(PRODUCT_FLAGS).toContain("chart_review_ai");
  for (const flag of [...PRODUCT_FLAGS, "unknown_feature"])
    expect(productFlagDefaultOn(flag)).toBe(flag === "chart_review_ai");
});
