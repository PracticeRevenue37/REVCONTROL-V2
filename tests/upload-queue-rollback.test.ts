import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const directory = "docs/reviews/2026-11-30-upload-queue/";
const undo = readFileSync(`${directory}UNDO.sql`, "utf8");
const apply = readFileSync(`${directory}PROPOSED.sql`, "utf8");
const postcheck = readFileSync(`${directory}POSTCHECK.sql`, "utf8");

function proposedFunction(name: string) {
  return apply.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}[\\s\\S]*?END \\$\\$;`))?.[0] ?? "";
}

describe("upload queue baseline integrity", () => {
  it.each([
    ["claim_next_upload_file", "f57905e91b687bf60ef348ad56211b2d"],
    ["claim_upload_slot", "afcaa4da025e57cd31868913ae672477"],
    ["upload_fail_overdue", "6c5a573d34efd022fb3d2a5e2130f1df"],
    ["file_processing_guard", "167a1e1eb910e9c2453a3290ce32f3e1"],
    ["quarantine_new_file", "a4bab6d1b6caae9a2ec9dbaffdc4489c"],
  ])("restores %s to its exact original definition hash", (name, expected) => {
    const match = undo.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}[\\s\\S]*?\\$function\\$;`));
    if (!match) throw new Error("Missing rollback definition");
    const definition = `${match[0].slice(0, -1)}\n`;
    expect(createHash("md5").update(definition).digest("hex")).toBe(expected);
  });
  it("guards every replaced timeout and registration function before installation", () => {
    const guard = apply.split("-- Waiting is not processing")[0] ?? "";
    for (const [name, hash] of [
      ["upload_fail_overdue()", "6c5a573d34efd022fb3d2a5e2130f1df"],
      ["file_processing_guard()", "167a1e1eb910e9c2453a3290ce32f3e1"],
      ["quarantine_new_file()", "a4bab6d1b6caae9a2ec9dbaffdc4489c"],
    ]) expect(guard).toContain(`md5(pg_get_functiondef('public.${name}'::regprocedure)) <> '${hash}'`);
  });
});

describe("processing deadline starts at processing, never upload or queue waiting", () => {
  it("expires only active files whose processing clock reached ten minutes", () => {
    const timeout = proposedFunction("upload_fail_overdue");
    expect(timeout).toContain("WHERE status IN ('parsing','quarantined')");
    expect(timeout).toContain("AND processing_started_at<=now()-interval '10 minutes'");
    expect(timeout).not.toContain("created_at");
    expect(postcheck).toContain("UPLOAD_TIMEOUT_STILL_USES_UPLOAD_TIME");
  });
  it("uses the same processing clock for late-completion rejection and starts on either active state", () => {
    const guard = proposedFunction("file_processing_guard");
    expect(guard).toContain("OLD.processing_started_at<=now()-interval '10 minutes'");
    expect(guard).toContain("NEW.status IN ('parsing','quarantined')");
    expect(guard).toContain("NEW.processing_started_at:=now()");
    expect(guard).not.toContain("OLD.created_at");
  });
  it("keeps newly registered files waiting as uploaded with content validation quarantined", () => {
    const registration = proposedFunction("quarantine_new_file");
    expect(registration).toContain("NEW.validation_status:='quarantined'");
    expect(registration).not.toContain("NEW.status:='quarantined'");
    for (const name of ["claim_next_upload_file", "claim_upload_slot"]) {
      expect(proposedFunction(name)).not.toContain("coalesce(processing_started_at");
    }
  });
  it("guards direct slot claims to waiting, clean files while stamping their actual start", () => {
    const claim = proposedFunction("claim_upload_slot");
    expect(claim).toContain("WHERE id=p_file AND org_id=p_org AND status='uploaded' AND error IS NULL;");
    expect(claim).toContain("processing_started_at=now()");
    expect(apply).not.toContain("deleted_at");
    expect(postcheck).not.toContain("deleted_at");
  });
});
