import { describe, expect, it } from "vitest";
import { recoveryStatusText } from "@/lib/recovery/types";
const money = (n: number) => `$${n.toFixed(2)}`;
describe("recovery status text", () => {
  it("shows partly recovered when a won appeal is paid less than the won amount", () => {
    expect(
      recoveryStatusText(
        { status: "won_awaiting_payment", recovered_amount: 50, won_amount: 200 },
        money,
      ),
    ).toBe("Partly recovered $50.00 of $200.00");
  });
  it("shows Won – awaiting payment before any payment", () => {
    expect(
      recoveryStatusText(
        { status: "won_awaiting_payment", recovered_amount: null, won_amount: 200 },
        money,
      ),
    ).toBe("Won – awaiting payment");
  });
  it("shows Recovered once fully paid", () => {
    expect(
      recoveryStatusText({ status: "recovered", recovered_amount: 200, won_amount: 200 }, money),
    ).toBe("Recovered");
  });
});
