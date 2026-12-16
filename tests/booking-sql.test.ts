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

describe("0200 booking settings fix", () => {
  const fix = readFileSync("docs/0200_booking_settings_fix.sql", "utf8");
  const fixRun = readFileSync("docs/0200_BOOKING_SETTINGS_FIX_RUN.sql", "utf8");
  const fixForward = fixRun.slice(0, fixRun.indexOf("/* UNDO"));
  const fixUndo = fixRun.slice(fixRun.indexOf("/* UNDO"));
  const fnOf = (text: string) => {
    const start = text.search(/CREATE (?:OR REPLACE )?FUNCTION public\.booking_settings_save/);
    return text.slice(start, text.indexOf("REVOKE ALL ON FUNCTION public.booking_settings_save", start));
  };
  const hash = createHash("sha256").update(readFileSync("docs/0200_booking_settings_fix.sql")).digest("hex");

  it("is the 0199 function body with only WHERE id = true added", () => {
    const before = fnOf(plain).replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION");
    const after = fnOf(fix).replace("    updated_by = auth.uid(), updated_at = now()\n  WHERE id = true;\n", "    updated_by = auth.uid(), updated_at = now();\n");
    expect(after).toBe(before);
    expect(fix).toContain("  WHERE id = true;");
  });
  it("keeps SECURITY DEFINER, search_path, REVOKE (PUBLIC, anon) and GRANT (authenticated, service_role)", () => {
    expect(fix).toContain("LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$");
    expect(fix).toContain("REVOKE ALL ON FUNCTION public.booking_settings_save(jsonb) FROM PUBLIC, anon;");
    expect(fix).toContain("GRANT EXECUTE ON FUNCTION public.booking_settings_save(jsonb) TO authenticated, service_role;");
  });
  it("guards the journal at 200 rows, inserts 1797769892601 with the plain file hash, and checks the live body first", () => {
    expect(fixForward).toMatch(/count\(\*\) FROM drizzle\.__drizzle_migrations\) <> 200 OR \(SELECT max\(created_at\) FROM drizzle\.__drizzle_migrations\) IS DISTINCT FROM 1797683492601/);
    expect(fixForward).toContain(`VALUES ('${hash}', 1797769892601)`);
    expect(fixForward).toContain("position('UPDATE booking_settings SET' in pg_get_functiondef('public.booking_settings_save(jsonb)'::regprocedure)) = 0");
    expect(fixForward).toContain("position('WHERE id = true' in pg_get_functiondef('public.booking_settings_save(jsonb)'::regprocedure)) > 0");
    expect(fixForward.indexOf("$preflight$")).toBeLessThan(fixForward.indexOf("CREATE OR REPLACE FUNCTION public.booking_settings_save"));
    expect(fixForward).toContain(fix.trimEnd());
  });
  it("has a guarded, commented undo that restores the 0199 body", () => {
    expect(fixUndo).toMatch(/<> 201/);
    expect(fixUndo).toContain(`'${hash}'`);
    expect(fixUndo).toContain(fnOf(plain).replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION").trimEnd());
    expect(fixUndo.trimEnd().endsWith("*/")).toBe(true);
    expect((fixRun.match(/\*\//g) ?? []).length).toBe(1);
  });
  it("every UPDATE and DELETE in 0199 and 0200 has a WHERE clause", () => {
    // 0199 is applied, so its booking_settings_save UPDATE stays as it was run; 0200 replaces that function and is checked instead.
    const without0199Save = (text: string) => text.replace(fnOf(plain), "");
    // Quoted text (such as the preflight search strings) is not a statement.
    // Line comments first: an apostrophe in a comment ("account's") must not open a quoted span.
    const unquoted = (text: string) => text.replace(/--[^\n]*/g, "").replace(/'[^']*'/g, "''");
    // Only forward statements run; the undo sits in a comment and deliberately restores the 0199 body.
    const forward = (text: string) => (text.includes("/* UNDO") ? text.slice(0, text.indexOf("/* UNDO")) : text);
    const files = { "0199 plain": unquoted(without0199Save(plain)), "0199 run": unquoted(without0199Save(forward(run))), "0200 plain": unquoted(fix), "0200 run": unquoted(forward(fixRun)) };
    let checked = 0;
    for (const [name, text] of Object.entries(files)) {
      for (const m of text.matchAll(/\b(?:UPDATE\s+[a-z_.]+|DELETE\s+FROM\s+[a-z_.]+)/gi)) {
        const end = text.indexOf(";", m.index!);
        const stmt = text.slice(m.index!, end);
        checked++;
        expect(/\bWHERE\b/i.test(stmt), `${name}: ${stmt.slice(0, 80)}`).toBe(true);
      }
    }
    // 0199 (excluding the replaced save function): call_book x2, call_reschedule x2, call_cancel, call_set_status = 6, in the plain file and the run's forward part.
    // 0200: the save UPDATE in the plain file and the run's forward part = 1 each.
    expect(checked).toBe(14);
  });
});

describe("0201 admin call cancel", () => {
  const fixPlain = readFileSync("docs/0201_admin_call_cancel.sql", "utf8");
  const fixRun = readFileSync("docs/0201_ADMIN_CALL_CANCEL_RUN.sql", "utf8");
  const fwd = fixRun.slice(0, fixRun.indexOf("/* UNDO"));
  const undo = fixRun.slice(fixRun.indexOf("/* UNDO"));
  const hash = createHash("sha256").update(readFileSync("docs/0201_admin_call_cancel.sql")).digest("hex");
  const fn = fixPlain.slice(fixPlain.indexOf("CREATE FUNCTION public.admin_call_cancel"), fixPlain.indexOf("REVOKE ALL ON FUNCTION public.admin_call_cancel"));

  it("has the 0200 run format with a 201-row journal guard and the 1797769892601 anchor", () => {
    expect(fixRun.startsWith("-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.\nBEGIN;")).toBe(true);
    expect(fwd).toMatch(/count\(\*\) FROM drizzle\.__drizzle_migrations\) <> 201 OR \(SELECT max\(created_at\) FROM drizzle\.__drizzle_migrations\) IS DISTINCT FROM 1797769892601/);
    expect(fwd).toContain(fixPlain.trimEnd());
    expect(fwd).toMatch(/COMMIT;\nSELECT count\(\*\) AS journal_rows/);
  });
  it("journals the plain file's sha256 at 1797856292601 and guards the undo at 202 rows", () => {
    expect(fwd).toContain(`VALUES ('${hash}', 1797856292601)`);
    expect(undo).toContain(`IS DISTINCT FROM '${hash}' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 202`);
    expect(undo).toContain(`hash='${hash}' AND created_at=1797856292601`);
    expect(undo.trimEnd().endsWith("*/")).toBe(true);
    expect((fixRun.match(/\*\//g) ?? []).length).toBe(1);
  });
  it("refuses to run twice and only after the 0199 functions and Cancelled status exist", () => {
    expect(fixPlain).toContain("to_regprocedure('public.admin_call_cancel(uuid)') IS NOT NULL THEN RAISE EXCEPTION 'STOP: admin_call_cancel already exists'");
    expect(fixPlain).toContain("to_regprocedure('public.booking_queue_emails(uuid,text,uuid)') IS NULL");
    expect(fixPlain).toContain("LIKE '%''Cancelled''%'");
  });
  it("is admin-checked, only cancels a Booked call whose slot has not ended, and logs and notifies", () => {
    expect(fn).toContain("PERFORM public.require_admin();");
    expect(fn).toMatch(/WHERE id = p_id AND status = 'Booked' AND slot_start \+ interval '30 minutes' > now\(\)/);
    expect(fn).toContain("SET status = 'Cancelled', cancelled_at = now()");
    expect(fn).toContain("'call_request_cancelled_by_admin'");
    expect(fn).toContain("PERFORM public.booking_queue_emails(r.id, 'cancelled', r.user_id);");
    expect(fn).toContain("LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$");
  });
  it("grants execute to authenticated and service_role and revokes only from PUBLIC and anon", () => {
    expect(fixPlain).toContain("REVOKE ALL ON FUNCTION public.admin_call_cancel(uuid) FROM PUBLIC, anon;");
    expect(fixPlain).toContain("GRANT EXECUTE ON FUNCTION public.admin_call_cancel(uuid) TO authenticated, service_role;");
    expect(fixRun).not.toMatch(/sandbox_exec/);
  });
  it("every UPDATE and DELETE in the forward 0201 statements has a WHERE clause", () => {
    for (const text of [fixPlain, fwd]) {
      const clean = text.replace(/--[^\n]*/g, "").replace(/'[^']*'/g, "''");
      const stmts = [...clean.matchAll(/\b(?:UPDATE\s+[a-z_.]+|DELETE\s+FROM\s+[a-z_.]+)/gi)].map((m) => clean.slice(m.index!, clean.indexOf(";", m.index!)));
      expect(stmts.length).toBeGreaterThan(0);
      for (const st of stmts) expect(/\bWHERE\b/i.test(st), st.slice(0, 80)).toBe(true);
    }
  });
});
