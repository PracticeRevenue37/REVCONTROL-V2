import { describe, expect, it } from "vitest";
import { detectX12 } from "@/backend/fns/connectors/types";
const enc = (s: string) => new TextEncoder().encode(s);
describe("connector file detection", () => {
  it("accepts 835 and 837 X12 files", () => {
    expect(detectX12(enc("ISA*00*~GS*HP~ST*835*0001~"))).toBe("835");
    expect(detectX12(enc("ISA*00*~GS*HC~ST*837*0001~"))).toBe("837P");
  });
  it("rejects anything that is not X12", () => {
    expect(detectX12(enc("claim_number,cpt\nA,99213"))).toBeNull();
  });
});
