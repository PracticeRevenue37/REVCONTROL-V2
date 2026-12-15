import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  LEIE_COLUMNS,
  leieRows,
  leieAdvance,
  leieStart,
  leieFailureRecord,
  leieActivateReason,
  logLeieDiagnostics,
} from "@/backend/fns/refresh-reference.server";

const id = "11111111-1111-4111-8111-111111111111";
const csv =
  LEIE_COLUMNS.join(",") +
  "\n" +
  Array.from({ length: 1000 }, (_, i) =>
    [
      `SYNTH${i}`,
      "TEST",
      "",
      "",
      "",
      "",
      "",
      "0000000000",
      "",
      "",
      "",
      "",
      "",
      "1128a1",
      "20200115",
      "",
      "",
      "",
    ].join(","),
  ).join("\n");
let records: Record<string, unknown>[];
beforeEach(() => {
  records = [];
  vi.spyOn(console, "log").mockImplementation((line) => records.push(JSON.parse(String(line))));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fake(failure?: string, claim?: Record<string, unknown>) {
  const rpc = vi.fn(async (fn: string) => ({
    data:
      fn === "ref_reload_begin"
        ? id
        : fn === "ref_reload_claim"
          ? claim
          : fn === "leie_activate"
            ? 1000
            : null,
    error: fn === failure ? { message: "SYNTHETIC PRIVATE ERROR" } : null,
  }));
  const remove = vi.fn(async () => ({ error: null }));
  const upload = vi.fn(async () => ({ error: failure === "upload" ? {} : null }));
  const db = {
    rpc,
    from: vi.fn((table: string) => {
      expect(table).toBe("ref_leie_staging");
      return { delete: () => ({ in: async () => ({ error: null }) }) };
    }),
    storage: { from: () => ({ upload, remove }) },
  };
  return { db, rpc, upload, remove };
}

it("emits only fixed fields, sanitized MIME and numeric counters", () => {
  logLeieDiagnostics(
    {
      stage: "body",
      reload_id: id,
      content_type: "Text/CSV; private=SECRET",
      http_status: 200,
      bytes: 25,
      row_count: -1,
    },
    new Error("SECRET PRIVATE BODY"),
  );
  expect(records[0]).toMatchObject({
    stage: "body",
    reload_id: id,
    content_type: "text/csv",
    http_status: 200,
    bytes: 25,
    row_count: null,
    error_code: "LEIE_RELOAD_FAILED",
  });
  expect(Object.keys(records[0]).sort()).toEqual(
    [
      "kind",
      "ts",
      "stage",
      "reload_id",
      "http_status",
      "content_type",
      "bytes",
      "row_count",
      "processed_rows",
      "activated_rows",
      "business_rows",
      "source_rows",
      "error_code",
      "invalid_row",
      "invalid_field",
      "invalid_reason",
    ].sort(),
  );
  expect(JSON.stringify(records)).not.toContain("SECRET");
});

it("records network failure at download with unknown HTTP and bytes", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("PRIVATE NETWORK BODY")));
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_DOWNLOAD_FAILED");
  expect(records.at(-1)).toMatchObject({
    stage: "download",
    http_status: null,
    bytes: null,
    error_code: "LEIE_DOWNLOAD_FAILED",
  });
  expect(JSON.stringify(records)).not.toContain("PRIVATE");
  expect(f.upload).not.toHaveBeenCalled();
  expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", {
    p_run: id,
    p_code: "LEIE_DOWNLOAD_FAILED_TYPE_HTTP_NA",
  });
});

it.each([
  [7, "123", "NPI", "NPI"],
  [8, "20260230", "DOB", "DATE"],
  [15, "invalid", "REINDATE", "DATE"],
  [16, "invalid", "WAIVERDATE", "DATE"],
  [14, "0", "EXCLDATE", "DATE"],
  [13, "", "EXCLTYPE", "REQUIRED"],
] as const)(
  "persists row and field for invalid column %s without raw values",
  async (column, value, field, reason) => {
    const lines = csv.split("\n");
    const row = lines[2].split(",");
    row[column] = value;
    lines[2] = row.join(",");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(lines.join("\r\n"))));
    const f = fake();
    await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_ROW_INVALID");
    expect(records.at(-1)).toMatchObject({
      invalid_row: 3,
      invalid_field: field,
      invalid_reason: reason,
      source_rows: 1000,
      row_count: 1,
      business_rows: 0,
    });
    expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", {
      p_run: id,
      p_code: `LEIE_ROW_INVALID_ERROR_HTTP_200_R3_F${column + 1}_${reason}`,
    });
    expect(f.upload).not.toHaveBeenCalled();
    expect(f.rpc).not.toHaveBeenCalledWith("leie_activate", expect.anything());
  },
);

it.each([
  ['SYNTH"ETIC', "QUOTE"],
  ['"SYNTHETIC"junk', "QUOTE"],
  ['"unterminated', "QUOTE"],
] as const)("records broken quoting position for %s", (value, reason) => {
  const row = csv.split("\n")[1].split(",");
  row[0] = value;
  try {
    leieRows(LEIE_COLUMNS.join(",") + "\r\n" + row.join(","));
    throw new Error("Expected refusal");
  } catch (error) {
    logLeieDiagnostics({ stage: "parse", reload_id: id }, error);
    expect(records.at(-1)).toMatchObject({
      invalid_row: 2,
      invalid_field: "LASTNAME",
      invalid_reason: reason,
    });
    expect(leieFailureRecord("LEIE_ROW_INVALID", error, 200)).toBe(
      "LEIE_ROW_INVALID_ERROR_HTTP_200_R2_F1_QUOTE",
    );
    expect(JSON.stringify(records)).not.toContain("SYNTH");
  }
});

it("records wrong field count with F0 and stays within the installed failure limit", () => {
  const row = csv.split("\n")[1].split(",");
  row.pop();
  try {
    leieRows(LEIE_COLUMNS.join(",") + "\n" + row.join(","));
    throw new Error("Expected refusal");
  } catch (error) {
    expect(leieFailureRecord("LEIE_ROW_INVALID", error, 200)).toBe(
      "LEIE_ROW_INVALID_ERROR_HTTP_200_R2_F0_COLUMNS",
    );
    expect(leieFailureRecord("LEIE_ROW_INVALID", error, 200)).toMatch(/^[A-Z][A-Z0-9_]{1,60}$/);
  }
});

it("records upstream non-200 HTML status without reading contents", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response("PRIVATE HTML", {
        status: 503,
        headers: { "content-type": "text/html; private=SECRET" },
      }),
    ),
  );
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_DOWNLOAD_FAILED");
  expect(records.at(-1)).toMatchObject({
    stage: "download",
    http_status: 503,
    content_type: "text/html",
    bytes: null,
  });
  expect(JSON.stringify(records)).not.toMatch(/PRIVATE|SECRET/);
  expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", {
    p_run: id,
    p_code: "LEIE_DOWNLOAD_FAILED_ERROR_HTTP_503",
  });
});

it.each([403, 503])("persists HTTP %s without upstream contents", async (status) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("SECRET", { status })));
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_DOWNLOAD_FAILED");
  expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", {
    p_run: id,
    p_code: `LEIE_DOWNLOAD_FAILED_ERROR_HTTP_${status}`,
  });
});

it("records the database's own activation reason as a fixed code", async () => {
  const claim = {
    id,
    status: "running",
    version: "SYNTHETIC",
    processed_rows: 1000,
    source_total: 1000,
    started_at: new Date().toISOString(),
  };
  const f = fake("leie_activate", claim);
  f.rpc.mockImplementation(async (fn: string) =>
    fn === "leie_activate"
      ? { data: null, error: { message: "LEIE_COUNT_OUT_OF_RANGE" } }
      : { data: (fn === "ref_reload_claim" ? claim : null) as never, error: null },
  );
  await expect(leieAdvance(f.db as never)).rejects.toThrow("LEIE_COUNT_OUT_OF_RANGE");
  expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", { p_run: id, p_code: "LEIE_COUNT_OUT_OF_RANGE" });
  expect(leieActivateReason("LEIE_INCOMPLETE 39000 of 80691")).toBe("LEIE_INCOMPLETE");
  expect(leieActivateReason("LEIE_ROW_INVALID")).toBe("LEIE_ROW_INVALID");
  expect(leieActivateReason("permission denied for table ref_leie SECRET")).toBe("LEIE_ACTIVATE_FAILED");
  expect(leieActivateReason("x LEIE_COUNT_OUT_OF_RANGE")).toBe("LEIE_ACTIVATE_FAILED");
  expect(leieActivateReason(undefined)).toBe("LEIE_ACTIVATE_FAILED");
});

it("persists timeout type and does not retain hostile exception details", async () => {
  const error = new Error("SECRET token URL patient body");
  error.name = "TimeoutError";
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(error));
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_DOWNLOAD_FAILED");
  expect(f.rpc).toHaveBeenCalledWith("ref_reload_fail", {
    p_run: id,
    p_code: "LEIE_DOWNLOAD_FAILED_TIMEOUT_HTTP_NA",
  });
  expect(leieFailureRecord("LEIE_LIST_TOO_SMALL", error, 200)).toBe("LEIE_LIST_TOO_SMALL");
  expect(leieFailureRecord("LEIE_RELOAD_TIMEOUT", error)).toBe("LEIE_RELOAD_TIMEOUT");
  expect(leieFailureRecord("HOSTILE", { name: "SECRET" }, 900)).toBe(
    "LEIE_RELOAD_FAILED_ERROR_HTTP_NA",
  );
  expect(leieFailureRecord("LEIE_FILE_INCOMPLETE", error, 200)).toMatch(/^[A-Z][A-Z0-9_]{1,60}$/);
});

it("surfaces failed failure-record persistence rather than silently claiming it was saved", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("PRIVATE")));
  const f = fake("ref_reload_fail");
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_FAILURE_RECORD_FAILED");
});

it("records body-read failure without inventing received byte count", async () => {
  const response = new Response(csv);
  vi.spyOn(response, "arrayBuffer").mockRejectedValue(new Error("PRIVATE BODY"));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_BODY_FAILED");
  expect(records.at(-1)).toMatchObject({
    stage: "body",
    bytes: null,
    error_code: "LEIE_BODY_FAILED",
  });
});

it("records HTML masquerading as CSV at parse without staging", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      new Response("<html>PRIVATE</html>", {
        headers: { "content-type": "text/html" },
      }),
    ),
  );
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow();
  expect(records.at(-1)).toMatchObject({ stage: "parse", bytes: 20, content_type: "text/html" });
  expect(f.upload).not.toHaveBeenCalled();
  expect(JSON.stringify(records)).not.toContain("PRIVATE");
});

it("records incomplete CSV count and keeps active data unchanged", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(csv.split("\n").slice(0, 2).join("\n"))),
  );
  const f = fake();
  await expect(leieStart(f.db as never)).rejects.toThrow("LEIE_FILE_INCOMPLETE");
  expect(records.at(-1)).toMatchObject({
    stage: "parse",
    row_count: 1,
    error_code: "LEIE_FILE_INCOMPLETE",
  });
  expect(f.upload).not.toHaveBeenCalled();
  expect(f.db.from).not.toHaveBeenCalled();
});

it.each([
  ["upload", "staging", "LEIE_STAGE_FAILED"],
  ["ref_reload_staged", "progress", "LEIE_PROGRESS_FAILED"],
])("records %s failure with actual bytes and parsed rows", async (failure, stage, code) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(csv)));
  const f = fake(failure);
  await expect(leieStart(f.db as never)).rejects.toThrow(code);
  expect(records.at(-1)).toMatchObject({
    stage,
    bytes: new TextEncoder().encode(csv).byteLength,
    row_count: 1000,
    error_code: code,
  });
  expect(f.rpc).not.toHaveBeenCalledWith("leie_activate", expect.anything());
});

it("records successful staging without implying activation", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(csv, { headers: { "content-type": "text/csv" } })),
  );
  const f = fake();
  expect(await leieStart(f.db as never)).toMatchObject({ status: "staged", total: 1000 });
  expect(records.at(-1)).toMatchObject({
    stage: "progress",
    row_count: 1000,
    activated_rows: null,
    error_code: null,
  });
});

it("keeps business rows out of saved parts and the staging-table insert", async () => {
  const business = [
    "",
    "",
    "",
    "SYNTHETIC BUSINESS",
    "",
    "",
    "",
    "0000000000",
    "00000000",
    "",
    "",
    "",
    "",
    "1128a1",
    "20200115",
    "00000000",
    "00000000",
    "",
  ].join(",");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(csv + "\n" + business)));
  const f = fake();
  expect(await leieStart(f.db as never)).toMatchObject({
    total: 1000,
    business_rows: 1,
    source_rows: 1001,
  });
  const call = f.upload.mock.calls[0] as unknown as [string, Blob];
  const saved = call?.[1];
  expect(saved).toBeInstanceOf(Blob);
  if (!saved) throw new Error("Missing synthetic saved part");
  const people = JSON.parse(await saved.text()) as { last_name: string }[];
  expect(people).toHaveLength(1000);
  expect(people.every((row) => row.last_name.startsWith("SYNTH"))).toBe(true);
  const insert = vi.fn(async (_rows: { last_name: string }[]) => ({ error: null }));
  const db = {
    rpc: vi.fn(async (fn: string) => ({
      data:
        fn === "ref_reload_claim"
          ? {
              id,
              status: "running",
              version: "SYNTHETIC",
              processed_rows: 0,
              source_total: 1000,
              started_at: new Date().toISOString(),
            }
          : null,
      error: null,
    })),
    from: vi.fn((table: string) => {
      expect(table).toBe("ref_leie_staging");
      return { delete: () => ({ eq: async () => ({ error: null }) }), insert };
    }),
    storage: { from: () => ({ download: async () => ({ data: saved, error: null }) }) },
  };
  expect(await leieAdvance(db as never)).toMatchObject({ done: false, rows: 1000 });
  const written = insert.mock.calls[0]?.[0] as unknown as { last_name: string }[];
  expect(written).toHaveLength(1000);
  expect(written.every((row) => row.last_name.startsWith("SYNTH"))).toBe(true);
  expect(db.rpc).not.toHaveBeenCalledWith("leie_activate", expect.anything());
});

it("records activation only after all rows have been processed", async () => {
  const f = fake(undefined, {
    id,
    status: "running",
    version: "SYNTHETIC",
    processed_rows: 1000,
    source_total: 1000,
    started_at: new Date().toISOString(),
  });
  expect(await leieAdvance(f.db as never)).toEqual({
    done: true,
    version: "SYNTHETIC",
    rows: 1000,
  });
  expect(records.at(-1)).toMatchObject({
    stage: "activation",
    processed_rows: 1000,
    activated_rows: 1000,
    error_code: null,
  });
});

it("records activation refusal without marking it successful", async () => {
  const f = fake("leie_activate", {
    id,
    status: "running",
    version: "SYNTHETIC",
    processed_rows: 1000,
    source_total: 1000,
    started_at: new Date().toISOString(),
  });
  await expect(leieAdvance(f.db as never)).rejects.toThrow("LEIE_ACTIVATE_FAILED");
  expect(records.at(-1)).toMatchObject({
    stage: "activation",
    activated_rows: null,
    error_code: "LEIE_ACTIVATE_FAILED",
  });
});
