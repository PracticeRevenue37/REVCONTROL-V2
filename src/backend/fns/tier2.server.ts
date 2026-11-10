// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
import { inspectChartNote, NOTE_REJECT_REASONS } from "@/lib/file-security";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: tier2                          (PRD 4 Journey B, 9.1, 9.2)
// Sample list + chart note intake for the Tier 2 documentation audit.
//
//   { action: "list", run_id }                          sampled encounters with account numbers
//                                                       (decrypted for the practice to pull notes)
//   { action: "ingest_note", encounter_id, storage_path, original_name }
//   { action: "ingest_bulk", run_id, files: [{ storage_path, original_name }] }
//        bulk: file names containing the account number and DOS are matched automatically
//
// Notes: PDF (text layer), DOCX, TXT. Scanned PDFs need OCR under a BAA and are rejected with a
// clear message. Full text and a de-identified copy (sent to AI) are stored encrypted.
// Secrets: PHI_KEY (same key as parse-file).
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { unzipSync, strFromU8 } from "fflate";
import { extractText, getDocumentProxy } from "unpdf";
import { inspectNotePdf } from "./_shared/note-pdf.server";
import { currentKeyId, decryptWithKey, encryptWithCurrent } from "./_shared/phi-keys.server";

// ---------- crypto (AES-256-GCM, bytea hex "\x" + iv + ciphertext) ----------
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/.{2}/g) ?? [], (x) => parseInt(x, 16));
export async function encryptPhi(plain: string): Promise<string> {
  return encryptWithCurrent(plain);
}
export async function decryptPhi(
  v: string | null | undefined,
  keyId?: string | null,
): Promise<string> {
  return decryptWithKey(v, keyId);
}

// ---------- text extraction ----------
export async function extractNoteText(name: string, bytes: Uint8Array): Promise<string> {
  if (/\.pdf$/i.test(name) || (bytes[0] === 0x25 && bytes[1] === 0x50)) {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return String(Array.isArray(text) ? text.join("\n") : text);
  }
  if (/\.docx$/i.test(name)) {
    const files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
    const xml = strFromU8(files["word/document.xml"] ?? new Uint8Array());
    return xml
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }
  return new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
}

// ---------- de-identification pass before any AI call (PRD 9.3) ----------
const LABELS =
  /^(\s*)(patient(?: name)?|name|pt name|dob|d\.o\.b\.|date of birth|birth ?date|address|home address|member id|member #|subscriber id|policy (?:id|number|#)|insurance id|mrn|medical record(?: number| #)?|account(?: number| #)?|acct #|phone|cell|home phone|ssn|social security(?: number)?|email|emergency contact)(\s*[:#-]\s*)(.+)$/gim;
export function deidentify(text: string, names: string[]): string {
  let t = text.replace(LABELS, (_m, sp, label, sep) => `${sp}${label}${sep}[REDACTED]`);
  for (const n of names) {
    for (const part of n.split(/[\s,]+/).filter((p) => p.length >= 2)) {
      t = t.replace(
        new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
        "[NAME]",
      );
    }
  }
  return t
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[SSN]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[EMAIL]")
    .replace(/\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, "[PHONE]")
    .replace(
      /\b\d{1,6}\s+(?:[A-Za-z0-9.]+\s){1,4}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|court|ct|way|place|pl|circle|cir)\b\.?(?:,?\s*(?:apt|suite|unit|#)\s*\w+)?/gi,
      "[ADDRESS]",
    );
}

// ---------- helpers ----------
/** Fixed-code rejection; message is plain language from NOTE_REJECT_REASONS, never file content. */
export class NoteRejected extends Error {
  constructor(public code: string) {
    super(NOTE_REJECT_REASONS[code] ?? NOTE_REJECT_REASONS.NOTE_CONTENT_REJECTED);
  }
}
function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}
const digits = (s: string) => s.replace(/\D/g, "");

type ClaimName = { patient_name_enc: string | null; phi_key_id?: string | null };
type SampleRow = {
  id: string;
  note_status: string;
  review_status: string;
  stratum: string | null;
  service_type: string | null;
  providers: { full_name: string | null } | null;
  claims:
    | (ClaimName & {
        claim_number: string | null;
        dos: string;
        patient_account_enc: string | null;
        claim_lines:
          | { line_no: number; cpt: string; modifiers: string[] | null; units: number | null }[]
          | null;
      })
    | null;
};

async function sampleRows(db: SupabaseClient, runId: string) {
  const rows = must(
    await db
      .from("sample_encounters")
      .select(
        "id,note_status,review_status,stratum,service_type,provider_id,providers(full_name),claims(id,claim_number,dos,patient_account_enc,patient_name_enc,phi_key_id,claim_lines(line_no,cpt,modifiers,units))",
      )
      .eq("run_id", runId)
      .order("provider_id")
      .order("pick_rank")
      .order("id"),
    "load sample",
  ) as unknown as SampleRow[];
  const out = [];
  for (const r of rows) {
    const lines = [...(r.claims?.claim_lines ?? [])].sort((a, b) => a.line_no - b.line_no);
    out.push({
      encounter_id: r.id,
      claim_number: r.claims?.claim_number ?? null,
      dos: r.claims?.dos as string,
      account: await decryptPhi(r.claims?.patient_account_enc, r.claims?.phi_key_id),
      provider: r.providers?.full_name ?? null,
      stratum: r.stratum,
      service_type: r.service_type,
      codes: lines
        .map(
          (l) =>
            l.cpt +
            (l.modifiers?.length ? "-" + l.modifiers.join(",") : "") +
            (Number(l.units) > 1 ? ` x${l.units}` : ""),
        )
        .join(", "),
      note_status: r.note_status,
      review_status: r.review_status,
      _name_enc: r.claims?.patient_name_enc,
    });
  }
  // stable order for the practice: provider, then date of service
  return out.sort(
    (a, b) =>
      String(a.provider).localeCompare(String(b.provider)) ||
      String(a.dos).localeCompare(String(b.dos)) ||
      a.encounter_id.localeCompare(b.encounter_id),
  );
}

async function ingest(
  db: SupabaseClient,
  orgId: string,
  actor: string,
  encounterId: string,
  storagePath: string,
  originalName: string,
) {
  if (!storagePath.startsWith(`${orgId}/`)) throw new Error("Invalid storage path");
  const enc = must(
    await db
      .from("sample_encounters")
      .select("id,run_id,org_id,claims(patient_name_enc,phi_key_id)")
      .eq("id", encounterId)
      .single(),
    "load encounter",
  ) as unknown as { org_id: string; claims: ClaimName | null };
  if (enc.org_id !== orgId) throw new Error("Encounter not found");
  const dl = await db.storage.from("uploads").download(storagePath);
  if (dl.error || !dl.data) throw new Error("Could not read the uploaded note");
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const file = must(
    await db
      .from("files")
      .insert({
        org_id: orgId,
        uploaded_by: actor,
        storage_path: storagePath,
        original_name: originalName,
        detected_type: "chart_note",
        status: "quarantined",
        size_bytes: bytes.length,
      })
      .select("id")
      .single(),
    "quarantine note",
  ) as { id: string };
  const reject = async (code: string, validated = false) => {
    await db
      .from("files")
      .update({
        validation_status: validated ? "validated" : "rejected",
        status: validated ? "quarantined" : "failed",
        error: { code },
      })
      .eq("id", file.id);
    throw new NoteRejected(code);
  };
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  let kind,
    pdfText: string | null = null;
  try {
    if (isPdf) {
      const r = await inspectNotePdf(bytes);
      kind = r.kind;
      pdfText = r.text;
    } else kind = await inspectChartNote(originalName, bytes);
  } catch (e) {
    const c =
      e instanceof Error && NOTE_REJECT_REASONS[e.message] ? e.message : "NOTE_CONTENT_REJECTED";
    return reject(c);
  }
  if (kind === "PNG" || kind === "JPEG") return reject("IMAGE_NEEDS_OCR", true);
  // shortcut: scanned PDFs are kept validated but not reviewed; sending page images to AI needs approval (images cannot be de-identified).
  if (kind === "SCANNED") return reject("PDF_SCANNED", true);
  let text: string;
  try {
    text = pdfText ?? (await extractNoteText(originalName, bytes)).trim();
  } catch {
    return reject("NO_TEXT");
  }
  if (text.replace(/\s/g, "").length < 40) return reject("NO_TEXT");
  const name = await decryptPhi(enc.claims?.patient_name_enc ?? null, enc.claims?.phi_key_id);
  must(
    await db
      .from("files")
      .update({ validation_status: "validated", status: "parsed", row_count: 1 })
      .eq("id", file.id),
    "validate note",
  );
  must(
    await db.from("chart_notes").upsert(
      {
        sample_encounter_id: encounterId,
        org_id: orgId,
        file_id: file.id,
        text_enc: await encryptPhi(text),
        deidentified_enc: await encryptPhi(deidentify(text, name ? [name] : [])),
        ocr_used: false,
        char_count: text.length,
        phi_key_id: currentKeyId(),
      },
      { onConflict: "sample_encounter_id" },
    ),
    "save note",
  );
  must(
    await db.from("sample_encounters").update({ note_status: "uploaded" }).eq("id", encounterId),
    "update encounter",
  );
  await db.from("audit_log").insert({
    actor_id: actor,
    org_id: orgId,
    action: "upload_chart_note",
    entity: "sample_encounters",
    entity_id: encounterId,
  });
  return { encounter_id: encounterId, chars: text.length };
}

/**
 * Bulk upload: a claim number in the file name (e.g. CLM500003) wins; otherwise "<account>_<DOS>"
 * (DOS as YYYY-MM-DD, YYYYMMDD or MMDDYYYY). Account+DOS matching several visits is ambiguous, never guessed.
 */
export function matchFile(
  fileName: string,
  sample: { encounter_id: string; account: string; dos: string; claim_number?: string | null }[],
): { hit: (typeof sample)[number] | null; ambiguous: boolean } {
  const upper = fileName.toUpperCase();
  const byClaim = sample.filter(
    (s) =>
      s.claim_number &&
      new RegExp(
        `(^|[^A-Z0-9])${s.claim_number.toUpperCase().replace(/[^A-Z0-9]/g, "")}([^A-Z0-9]|$)`,
      ).test(upper),
  );
  if (byClaim.length === 1) return { hit: byClaim[0], ambiguous: false };
  const d = digits(fileName);
  const hits = sample.filter((s) => {
    const acct = digits(s.account);
    if (!acct || !d.includes(acct)) return false;
    const [y, m, day] = s.dos.split("-");
    return [y + m + day, m + day + y].some((x) => d.replace(acct, "").includes(x));
  });
  return hits.length === 1
    ? { hit: hits[0], ambiguous: false }
    : { hit: null, ambiguous: hits.length > 1 };
}

// ---------- HTTP ----------
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u } = await userDb.auth.getUser(token);
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  let body: {
    action?: string;
    run_id?: string | null;
    encounter_id: string;
    storage_path: string;
    original_name?: string | null;
    files?: { storage_path: string; original_name: string }[] | null;
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // which org is this about? (RLS decides visibility with the caller's own token)
  let runId: string | null = body.run_id ?? null;
  if (body.encounter_id) {
    const { data: e } = await userDb
      .from("sample_encounters")
      .select("run_id")
      .eq("id", body.encounter_id)
      .maybeSingle();
    if (!e) return json({ error: "Encounter not found" }, 404);
    runId = e.run_id;
  }
  const { data: run } = await userDb
    .from("audit_runs")
    .select("id,org_id,tier,status")
    .eq("id", runId ?? "")
    .maybeSingle();
  if (!run || run.tier !== 2) return json({ error: "Audit not found" }, 404);
  const { data: isPractice } = await userDb.rpc("is_practice_user", { target_org: run.org_id });
  const { data: isReviewer } = await userDb.rpc("is_internal_reviewer");

  try {
    if (body.action === "list") {
      if (!isPractice && !isReviewer) return json({ error: "Not allowed" }, 403);
      const rows = (await sampleRows(db, run.id)).map(({ _name_enc, ...r }) => r);
      const logged = await db.from("audit_log").insert({
        actor_id: u.user.id,
        org_id: run.org_id,
        action: "view_sample_list",
        entity: "audit_runs",
        entity_id: run.id,
      });
      if (logged.error) return json({ error: "Sample list unavailable." }, 503);
      return json({ run_status: run.status, encounters: rows });
    }
    if (!isPractice) return json({ error: "Only practice users can upload notes" }, 403);
    if (!["awaiting_notes", "failed"].includes(run.status))
      return json({ error: "This audit is no longer taking notes" }, 409);
    if (body.action === "ingest_note") {
      return json(
        await ingest(
          db,
          run.org_id,
          u.user.id,
          body.encounter_id,
          body.storage_path,
          body.original_name ?? "note.txt",
        ),
      );
    }
    if (body.action === "ingest_bulk") {
      const sample = await sampleRows(db, run.id);
      const results = [];
      const used = new Set<string>();
      for (const f of (body.files ?? []) as { storage_path: string; original_name: string }[]) {
        const { hit, ambiguous } = matchFile(f.original_name, sample);
        if (!hit) {
          results.push({
            file: f.original_name,
            matched: false,
            reason: ambiguous
              ? "Several sampled visits share this account and date. Add the claim number to the file name, e.g. ACCT100575_2025-10-09_CLM500003.txt"
              : "No sampled encounter matches this file name",
          });
          continue;
        }
        if (used.has(hit.encounter_id)) {
          results.push({
            file: f.original_name,
            matched: true,
            encounter_id: hit.encounter_id,
            reason:
              "Another file in this upload already matched this visit; only the first was kept",
          });
          continue;
        }
        try {
          await ingest(
            db,
            run.org_id,
            u.user.id,
            hit.encounter_id,
            f.storage_path,
            f.original_name,
          );
          used.add(hit.encounter_id);
          results.push({ file: f.original_name, matched: true, encounter_id: hit.encounter_id });
        } catch (e) {
          if (!(e instanceof NoteRejected)) console.error("TIER2_NOTE_FAILED");
          results.push({
            file: f.original_name,
            matched: true,
            encounter_id: hit.encounter_id,
            reason:
              e instanceof NoteRejected ? e.message : "Note could not be saved. Please try again.",
          });
        }
      }
      return json({ results });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    if (e instanceof NoteRejected) return json({ error: e.message, code: e.code }, 400);
    console.error("TIER2_FAILED");
    return json({ error: "Note could not be saved. Please try again." }, 400);
  }
}

if (!Deno.env.get("TIER2_TEST")) Deno.serve(handler);
