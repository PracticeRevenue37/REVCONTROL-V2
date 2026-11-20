import { z } from "zod";
import { authenticatedSecurity, takeRate } from "./_shared/security.server";
import { contractSchema, rateSchema, type ContractDashboard } from "@/lib/contracts/schema";
import { inspectUpload } from "@/lib/file-security";
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const contractExportComplete = (d: ContractDashboard) =>
  d.lines.filter((line) => line.flagged).length === d.by_month.reduce((n, month) => n + Number(month.lines), 0);
export async function parseContractCsv(bytes: Uint8Array) {
  if (bytes.length > 5 * 1024 * 1024 || inspectUpload(bytes) !== "CSV") throw new Error("FORMAT");
  const { parseCsv } = await import("./parse-file.server");
  const rows = parseCsv(new TextDecoder().decode(bytes));
  const h = (rows.shift() ?? []).map((s) => s.trim().toLowerCase());
  const get = (r: string[], k: string) => r[h.indexOf(k)] ?? "";
  if (!h.includes("cpt") || !h.includes("rate")) throw new Error("COLUMNS");
  return rows
    .filter((r) => r.some((v) => v.trim()))
    .map((r) => {
      const rate = get(r, "rate").trim();
      if (!rate) throw new Error("RATE_REQUIRED");
      return rateSchema.parse({
        cpt: get(r, "cpt"),
        rate: Number(rate),
        modifier: get(r, "modifier").trim().toUpperCase(),
        setting: get(r, "setting") || "both",
      });
    });
}
export async function handleContracts(request: Request) {
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  if (!["practice_owner", "practice_member", "admin"].includes(auth.ctx.role ?? ""))
    return reply({ error: "Not allowed." }, 403);
  const raw = await request.json().catch(() => null);
  const parsed = z
    .object({
      action: z.enum(["save", "parse", "export", "localities"]),
      org_id: z.string().uuid().optional(),
      payload: z.unknown().optional(),
      activate: z.boolean().optional(),
      csv: z
        .string()
        .max(5 * 1024 * 1024)
        .optional(),
    })
    .safeParse(raw);
  if (!parsed.success) return reply({ error: "Invalid request." }, 400);
  const b = parsed.data;
  if (b.action === "localities") {
    if (auth.ctx.role !== "admin") return reply({ error: "Not allowed." }, 403);
  } else {
    if (!b.org_id) return reply({ error: "Choose a practice." }, 400);
    const access = await auth.db.rpc("scrub_can_access", { p_org: b.org_id });
    if (access.error || !access.data) return reply({ error: "Not allowed." }, 403);
  }
  if (!(await takeRate(`contracts:${auth.user.id}`, 30, 3600)))
    return reply({ error: "Please try again later." }, 429);
  try {
    if (b.action === "parse") {
      if (!["practice_owner", "admin"].includes(auth.ctx.role ?? ""))
        return reply({ error: "Not allowed." }, 403);
      return reply({ rates: await parseContractCsv(new TextEncoder().encode(b.csv ?? "")) });
    }
    if ((await auth.db.rpc("security_require_step_up")).error)
      return reply({ error: "Please verify your identity again." }, 403);
    if (b.action === "localities") {
      if (auth.ctx.role !== "admin") return reply({ error: "Not allowed." }, 403);
      const bytes = new TextEncoder().encode(b.csv ?? "");
      if (inspectUpload(bytes) !== "CSV") throw new Error("FORMAT");
      const { parseCsv } = await import("./parse-file.server");
      const lines = parseCsv(new TextDecoder().decode(bytes));
      const headers = (lines.shift() ?? []).map((h) => h.trim().toLowerCase());
      const cols = [
        "year",
        "locality",
        "cpt",
        "modifier",
        "nonfacility_rate",
        "facility_rate",
        "mult_proc_indicator",
        "version",
        "source",
      ];
      if (
        ![
          "year",
          "locality",
          "cpt",
          "nonfacility_rate",
          "facility_rate",
          "version",
          "source",
        ].every((k) => headers.includes(k))
      )
        throw new Error("COLUMNS");
      const schema = z.object({
        year: z.coerce.number().int().min(2000).max(2100),
        locality: z.string().min(1).max(20),
        cpt: z.string().regex(/^[A-Z0-9]{5}$/),
        modifier: z.string().regex(/^([A-Z0-9]{2})?$/),
        nonfacility_rate: z.coerce.number().nonnegative(),
        facility_rate: z.coerce.number().nonnegative(),
        mult_proc_indicator: z.string(),
        version: z.string().min(1).max(100),
        source: z
          .string()
          .url()
          .refine((s) => new URL(s).hostname === "www.cms.gov" && new URL(s).protocol === "https:"),
      });
      const rows = lines
        .filter((r) => r.some((v) => v.trim()))
        .map((r) =>
          schema.parse(Object.fromEntries(cols.map((k) => [k, r[headers.indexOf(k)] ?? ""]))),
        );
      const result = await auth.db.rpc("contract_import_localities", { p_rows: rows });
      if (result.error) throw new Error("IMPORT");
      return reply({ rows: result.data });
    }
    if (b.action === "save") {
      const p = contractSchema.safeParse(b.payload);
      if (!p.success)
        return reply(
          { error: "Check dates, required rates, and unique procedure/modifier rules." },
          400,
        );
      const r = await auth.db.rpc("contract_save", {
        p_org: b.org_id,
        p_payload: p.data,
        p_activate: b.activate ?? false,
      });
      if (r.error) throw new Error("SAVE");
      return reply({ id: r.data });
    }
    const r = await auth.db.rpc("contract_dashboard", { p_org: b.org_id });
    if (r.error) throw new Error("READ");
    const d = r.data as unknown as ContractDashboard;
    if (!contractExportComplete(d))
      return reply({ error: "This export would omit contract findings. Full export support is required; no partial file was downloaded.", code: "EXPORT_INCOMPLETE" }, 409);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const log = await supabaseAdmin.from("audit_log").insert({
      actor_id: auth.user.id,
      org_id: b.org_id,
      action: "export_contract_variance",
      entity: "contract_line_calculations",
    });
    if (log.error) throw new Error("LOG");
    return reply({
      rows: d.lines
        .filter((l) => l.flagged)
        .map((l) => ({
          claim_ref: l.claim_ref,
          payer: l.payer,
          cpt: l.cpt,
          month: l.dos.slice(0, 7),
          expected: l.expected,
          allowed: l.allowed,
          variance: l.variance,
          explanation: l.trace.steps
            .map(
              (s) =>
                `${s.step}${s.amount !== undefined ? `: ${s.amount}` : ""}${s.factor !== undefined ? ` × ${s.factor}` : ""}`,
            )
            .join(" → "),
        })),
    });
  } catch {
    return reply(
      {
        error:
          "Contract request could not complete. Check dates, overlap, locality coverage and fee-schedule columns.",
      },
      409,
    );
  }
}
export const getHandler = () => handleContracts;
