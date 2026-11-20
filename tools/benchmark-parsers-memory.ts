// Offline only: synthetic strings in memory, no ingestion handler, network or database calls.
import { parse837P, parse835, parseCsv } from "../src/backend/fns/parse-file.server";

const count = 100_000;
const isa = "ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*TEST           *261120*1300*^*00501*000000001*0*T*:~";
const input = {
  "837P": isa + "ST*837*1~" + Array.from({ length: count }, (_, i) => `CLM*TEST${i}*100***11:B:1~LX*1~SV1*HC:99213*100*UN*1***1~DTP*472*D8*20261101~`).join("") + "SE*1*1~",
  "835": isa + "ST*835*1~N1*PR*Synthetic payer~" + Array.from({ length: count }, (_, i) => `CLP*TEST${i}*1*100*80*0~SVC*HC:99213*100*80~DTM*472*20261101~`).join("") + "SE*1*1~",
  "CSV": "claim_number,cpt,charge\n" + Array.from({ length: count }, (_, i) => `TEST${i},99213,100`).join("\n"),
};
for (const format of ["837P", "835", "CSV"] as const) {
  const start = performance.now();
  const lines = format === "837P" ? parse837P(input[format]).reduce((n, claim) => n + claim.lines.length, 0)
    : format === "835" ? parse835(input[format]).length : parseCsv(input[format]).length - 1;
  const seconds = (performance.now() - start) / 1000;
  if (lines !== count) throw new Error(`${format}: expected ${count}, got ${lines}`);
  console.log(JSON.stringify({ format, lines, seconds: Number(seconds.toFixed(4)), lines_per_second: Math.round(lines / seconds) }));
}