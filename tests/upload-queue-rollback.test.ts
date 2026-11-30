import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const directory = "docs/reviews/2026-11-30-upload-queue/";
const undo = readFileSync(`${directory}UNDO.sql`, "utf8");
const apply = readFileSync(`${directory}PROPOSED.sql`, "utf8");

describe("upload queue baseline integrity", () => {
  it.each([
    ["claim_next_upload_file", "f57905e91b687bf60ef348ad56211b2d"],
    ["claim_upload_slot", "afcaa4da025e57cd31868913ae672477"],
  ])("restores %s to its exact original definition hash", (name, expected) => {
    const match = undo.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}[\\s\\S]*?\\$function\\$;`));
    if (!match) throw new Error("Missing rollback definition");
    const definition = `${match[0].slice(0, -1)}\n`;
    expect(createHash("md5").update(definition).digest("hex")).toBe(expected);
  });
  it("guards the unchanged ten-minute timeout function before installation", () => {
    const guard = apply.split("CREATE FUNCTION")[0] ?? "";
    expect(guard.match(/md5\(pg_get_functiondef\('public\.upload_fail_overdue\(\)'::regprocedure\)\) <> '([^']+)'/)?.[1])
      .toBe("6c5a573d34efd022fb3d2a5e2130f1df");
  });
});