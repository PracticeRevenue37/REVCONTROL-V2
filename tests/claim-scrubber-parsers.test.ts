import { describe, expect, it } from "vitest";
import { parseDrafts } from "@/backend/fns/claim-scrubber.server";
import { parse835 } from "@/backend/fns/parse-file.server";
const bytes = (s: string) => new TextEncoder().encode(s);
const isa =
  "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*TEST           *261029*1030*^*00501*000000001*0*T*:~";
describe("Isolated claim parsing", () => {
  it("accepts CSV with planted diagnosis and units errors for scoring", async () => {
    const c = await parseDrafts(
      bytes(
        "claim number,line no,patient account,dos,rendering npi,payer,cpt,charge,pos,units,diagnosis,auth number\nSYNTH,1,TEST,2026-10-29,1234567893,Test payer,17003,100,11,20,,\n",
      ),
    );
    expect(c[0].lines[0].units).toBe(20);
    expect(c[0].lines[0].icd10).toEqual([]);
  });
  it("preserves 837P authorization and modifiers without writing historical claims", async () => {
    const c = await parseDrafts(
      bytes(
        isa +
          "GS*HC*A*B*20261029*1030*1*X*005010X222A1~ST*837*1*005010X222A1~NM1*IL*1*TEST*PATIENT****MI*SYNTH~NM1*PR*2*Test payer~CLM*SYNTH*100***11:B:1~REF*G1*AUTH-SYNTH~HI*ABK:J309~SV1*HC:99213:25*100*UN*1***1~DTP*472*D8*20261029~SE*10*1~GE*1*1~IEA*1*000000001~",
      ),
    );
    expect(c[0].lines[0].auth_number).toBe("AUTH-SYNTH");
    expect(c[0].lines[0].modifiers).toEqual(["25"]);
    expect(c[0].lines[0].icd10).toEqual(["J309"]);
  });
  it("retains remitted modifiers without changing payment amounts", () => {
    const r = parse835(
      isa +
        "ST*835*1~CLP*SYNTH*1*100*80*20~SVC*HC:99213:25*100*80~CAS*PR*1*20~SE*5*1~IEA*1*000000001~",
    )[0];
    expect(r.remitted_modifiers).toEqual(["25"]);
    expect(r.paid).toBe(80);
    expect(r.allowed).toBe(100);
  });
  it("rejects 835 as unsubmitted claim intake", async () =>
    expect(parseDrafts(bytes(isa + "ST*835*1~SE*2*1~IEA*1*1~"))).rejects.toThrow(
      "SCRUB_FORMAT_REJECTED",
    ));
});
