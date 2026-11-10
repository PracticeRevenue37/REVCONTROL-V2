import { expect, it } from "vitest";
import { PRODUCT_FLAGS, productFlagDefaultOn } from "../src/lib/product-operations";

it("missing flags cannot show Enabled or a nonzero default rollout", () => {
  for (const flag of [...PRODUCT_FLAGS, "unknown_feature"])
    expect(productFlagDefaultOn(flag)).toBe(false);
});
