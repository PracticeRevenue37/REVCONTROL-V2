import { describe, expect, it } from "vitest";
import { inspectUpload, MAX_UPLOAD_BYTES, PHI_URL_SECONDS } from "../src/lib/file-security";
const bytes = (s: string) => new TextEncoder().encode(s);
describe("server upload rules", () => {
  it("permits CSV by contents", () =>
    expect(inspectUpload(bytes("code,amount\n99213,20"))).toBe("CSV"));
  it("rejects Office/ZIP even with a CSV filename", () =>
    expect(() => inspectUpload(bytes("PK\x03\x04malicious"))).toThrow());
  it("rejects scripts", () =>
    expect(() => inspectUpload(bytes("code,data\n1,<script>alert(1)</script>"))).toThrow());
  it("rejects formulas", () =>
    expect(() => inspectUpload(bytes('code,data\n1,"=WEBSERVICE(1)"'))).toThrow());
  it("accepts text PDF only for chart notes", () => {
    expect(inspectUpload(bytes("%PDF-1.4\n%%EOF"), true)).toBe("PDF");
    expect(() => inspectUpload(bytes("%PDF-1.4\n%%EOF"))).toThrow();
  });
  it("rejects PDF actions", () =>
    expect(() => inspectUpload(bytes("%PDF-1.4\n/JavaScript (alert)\n%%EOF"), true)).toThrow());
  it("quarantines compressed PDF streams until approved scanning exists", () =>
    expect(() => inspectUpload(bytes("%PDF-1.4\n/Filter /FlateDecode\n%%EOF"), true)).toThrow());
  it("rejects renamed 837 institutional transactions", () =>
    expect(() => inspectUpload(bytes("ISA*fake~ST*837*0001*005010X223~IEA*1*1~"))).toThrow());
  it("accepts only professional 837 and payment 835 envelopes", () => {
    const isa =
      "ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *260101*1200*^*00501*000000001*0*P*:~";
    expect(
      inspectUpload(
        bytes(
          `${isa}GS*HC*S*R*20260101*1200*1*X*005010X222A1~ST*837*1~SE*2*1~GE*1*1~IEA*1*000000001~`,
        ),
      ),
    ).toBe("837P");
    expect(inspectUpload(bytes(`${isa}ST*835*1~SE*2*1~IEA*1*000000001~`))).toBe("835");
  });
  it("enforces 50MB cap", () => {
    expect(MAX_UPLOAD_BYTES).toBe(52428800);
    expect(() => inspectUpload(new Uint8Array(MAX_UPLOAD_BYTES + 1))).toThrow("FILE_SIZE_REJECTED");
  });
  it("limits PHI links to five minutes", () => expect(PHI_URL_SECONDS).toBe(300));
});
