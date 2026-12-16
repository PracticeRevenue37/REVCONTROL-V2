import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const run = readFileSync("docs/0199_BOOKING_RUN.sql", "utf8");
const plain = readFileSync("docs/0199_booking.sql", "utf8");
const forward = run.slice(0, run.indexOf("/* UNDO"));
const undo = run.slice(run.indexOf("/* UNDO"));

describe("0199 booking run file", () => {
  it("matches the 0198 format: journal guard, body, journal row, guarded inert undo", () => {
    expect(run.startsWith("-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.\nBEGIN;")).toBe(true);
    expect(forward).toMatch(/count\(\*\) FROM drizzle\.__drizzle_migrations\) <> 199/);
    expect(forward).toContain("1797597092601");
    expect(forward).toContain(plain);
    expect(forward).toMatch(/COMMIT;\nSELECT count\(\*\) AS journal_rows/);
    expect(undo).toMatch(/\$undo_guard\$/);
    expect(undo).toMatch(/<> 200/);
    expect(undo.trimEnd().endsWith("*/")).toBe(true);
    expect((run.match(/\*\//g) ?? []).length).toBe(1);
  });
  it("journals the sha256 of the plain companion file", () => {
    const hash = createHash("sha256").update(readFileSync("docs/0199_booking.sql")).digest("hex");
    expect(forward).toContain(`VALUES ('${hash}', 1797683492601)`);
    expect(undo).toContain(`hash='${hash}' AND created_at=1797683492601`);
  });
  it("compares the live status and topic constraints with exact text before replacing them", () => {
    expect(plain).toMatch(/pg_get_constraintdef[\s\S]*call_requests_status_check[\s\S]*IS DISTINCT FROM\s+\$c\$CHECK \(\(status = ANY \(ARRAY\['New'::text, 'Contacted'::text, 'Done'::text\]\)\)\)\$c\$ THEN RAISE EXCEPTION 'STOP/);
    expect(plain).toMatch(/call_requests_topic_check[\s\S]*IS DISTINCT FROM/);
    expect(plain.indexOf("STOP: call_requests status check changed")).toBeLessThan(plain.indexOf("DROP CONSTRAINT call_requests_status_check"));
  });
  it("enforces one booking per slot and per practice in the database", () => {
    expect(plain).toMatch(/UNIQUE INDEX call_requests_one_booked_slot ON public\.call_requests \(slot_start\) WHERE status = 'Booked'/);
    expect(plain).toMatch(/UNIQUE INDEX call_requests_one_booked_per_org[\s\S]*WHERE status = 'Booked' AND org_id IS NOT NULL/);
  });
  it("keeps booking functions server-only except the two admin functions", () => {
    for (const fn of ["booking_open_slots(date, date)", "booking_availability(date, date, uuid)", "booking_queue_emails(uuid, text, uuid)", "call_book(jsonb, uuid, uuid)", "call_reschedule(uuid, jsonb, uuid, uuid)", "call_cancel(uuid, uuid, uuid)"]) {
      expect(plain).toContain(`REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon, authenticated;`);
      expect(plain).toContain(`GRANT EXECUTE ON FUNCTION public.${fn} TO service_role;`);
    }
    expect(plain).toContain("GRANT EXECUTE ON FUNCTION public.call_set_status(uuid, text) TO authenticated, service_role;");
    expect(plain).toMatch(/booking_settings_save[\s\S]*security_require_step_up\(\);\n\s+PERFORM public\.require_admin\(\)/);
    expect(plain).toMatch(/ALTER TABLE public\.booking_settings ENABLE ROW LEVEL SECURITY/);
    expect(plain).toMatch(/REVOKE ALL ON TABLE public\.booking_settings FROM PUBLIC, anon, authenticated/);
  });
  it("closes past unmarked calls first, sets call_booked like booking-webhook and mails the account address only", () => {
    const book = plain.slice(plain.indexOf("CREATE FUNCTION public.call_book"), plain.indexOf("CREATE FUNCTION public.call_reschedule"));
    expect(book.indexOf("SET status = 'Done'")).toBeGreaterThan(-1);
    expect(book.indexOf("SET status = 'Done'")).toBeLessThan(book.indexOf("INSERT INTO call_requests"));
    expect(book).toContain("lead_status IN ('tier2_requested', 'tier2_delivered') THEN lead_status ELSE 'call_booked'");
    expect(plain).toMatch(/SELECT lower\(u\.email\) INTO v_to FROM auth\.users u WHERE u\.id = p_user/);
    expect(plain).not.toMatch(/to_email[^;]*r\.email/);
  });
  it("names only roles that exist on the live database (no sandbox_exec, no copied role)", () => {
    const allowed = new Set(["public", "anon", "authenticated", "service_role"]);
    for (const [name, text] of [["run", run], ["plain", plain]] as const) {
      const lists = [...text.matchAll(/^\s*(?:GRANT|REVOKE)\b[^;]*?\b(?:TO|FROM)\s+([^;]+);/gm)].map((m) => m[1]);
      expect(lists.length, name).toBeGreaterThan(0);
      for (const list of lists)
        for (const role of list.split(",").map((r) => r.trim()))
          expect(allowed.has(role.toLowerCase()), `${name}: ${role}`).toBe(true);
    }
  });
  it("journals the plain file hash in the run file's journal row and undo guard", () => {
    const hash = createHash("sha256").update(readFileSync("docs/0199_booking.sql")).digest("hex");
    expect(run.match(new RegExp(hash, "g"))?.length).toBe(3);
  });
  it("never touches drizzle migrations or the old intake function", () => {
    expect(plain).not.toMatch(/call_request_submit\b.*(CREATE|REPLACE|DROP)|(CREATE|DROP)[^;]*FUNCTION public\.call_request_submit/);
    expect(existsSync("drizzle/migrations/0199_booking.sql")).toBe(false);
  });
});
