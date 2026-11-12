import { describe, expect, it } from "vitest";
import { LEIE_COLUMNS, leieRows } from "@/backend/fns/refresh-reference.server";

const person = ["SYNTHETIC", "TEST", "", "", "", "", "", "0000000000", "19700101", "", "", "ZZ", "", "1128a1", "20200115", "00000000", "", ""];
const csv = (rows: string[][], header = LEIE_COLUMNS) => [header.join(","), ...rows.map(r => r.join(","))].join("\n");

describe("strict LEIE source validation", () => {
  it("accepts the exact 18-column OIG header and a valid person", () => {
    expect(leieRows(csv([person]))).toMatchObject({ sourceRows: 1, businessRows: 0, rows: [{ last_name: "SYNTHETIC", dob: "1970-01-01", npi: null }] });
  });
  it.each([8, 15, 16])("accepts zero sentinel in optional date column %s as empty", (column) => {
    const row = [...person]; row[column] = "00000000";
    const parsed = leieRows(csv([row]));
    expect(parsed.rows).toHaveLength(1);
    if (column === 8) expect(parsed.rows[0]?.dob).toBeNull();
    if (column === 15) expect(parsed.rows[0]?.reinstate_date).toBeNull();
    // WAIVERDATE is validated but intentionally not stored in the person DTO.
    if (column === 16) expect(parsed.rows[0]?.last_name).toBe("SYNTHETIC");
  });
  it("normalizes all official empty sentinels together without dropping the person", () => {
    const row = [...person];
    row[7] = "0000000000";
    for (const column of [8, 15, 16]) row[column] = "00000000";
    expect(leieRows(csv([row]))).toMatchObject({
      sourceRows: 1, businessRows: 0,
      rows: [{ npi: null, dob: null, reinstate_date: null, excl_date: "2020-01-15" }],
    });
  });
  it.each([LEIE_COLUMNS.slice(1), [...LEIE_COLUMNS, "EXTRA"], [...LEIE_COLUMNS].reverse(), LEIE_COLUMNS.map(c => c.toLowerCase()), LEIE_COLUMNS.map(c => ` ${c}`)].map(header => [header]))("refuses any non-exact header", (header) => {
    expect(() => leieRows(csv([person], header))).toThrow("LEIE_HEADER_INVALID");
  });
  it("counts BUSNAME with no LASTNAME separately without discarding people", () => {
    const business = [...person]; business[0] = ""; business[3] = "SYNTHETIC BUSINESS";
    const parsed = leieRows(csv([person, business]));
    expect(parsed.businessRows).toBe(1); expect(parsed.sourceRows).toBe(2); expect(parsed.rows).toHaveLength(1);
  });
  it.each(["name", "columns", "date", "npi", "exclusion", "business-date"])("fails the entire parse for invalid %s", (kind) => {
    const bad = [...person];
    if (kind === "name") { bad[0] = ""; bad[3] = ""; }
    if (kind === "columns") bad.pop();
    if (kind === "date") bad[8] = "20260230";
    if (kind === "npi") bad[7] = "123";
    if (kind === "exclusion") bad[14] = "00000000";
    if (kind === "business-date") { bad[0] = ""; bad[3] = "SYNTHETIC BUSINESS"; bad[15] = "invalid"; }
    expect(() => leieRows(csv([person, bad]))).toThrow("LEIE_ROW_INVALID");
  });
  it.each(['"unterminated', 'SYNTH"ETIC', '"SYNTHETIC"junk'])("rejects broken quoting instead of losing rows", (value) => {
    const bad = [...person]; bad[0] = value;
    expect(() => leieRows(csv([bad]))).toThrow("LEIE_ROW_INVALID");
  });
  it("accepts escaped quotes, CRLF and BOM without weakening header comparison", () => {
    const row = [...person]; row[0] = '"SYNTHETIC ""TEST"""';
    expect(leieRows("\uFEFF" + csv([row]).replaceAll("\n", "\r\n") + "\r\n").rows[0]?.last_name).toBe('SYNTHETIC "TEST"');
  });
  it("does not silently ignore an interior blank record", () => {
    expect(() => leieRows(csv([person]) + "\n\n" + person.join(","))).toThrow("LEIE_ROW_INVALID");
  });
});