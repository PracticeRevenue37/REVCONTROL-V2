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
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { unzipSync, strFromU8 } from "npm:fflate@0.8.2";
import { extractText, getDocumentProxy } from "npm:unpdf@0.12.1";

// ---------- crypto (AES-256-GCM, bytea hex "\x" + iv + ciphertext) ----------
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const fromHex = (h: string) => Uint8Array.from(h.match(/.{2}/g) ?? [], (x) => parseInt(x, 16));
let key: CryptoKey | null = null;
async function getKey() {
  if (key) return key;
  const raw = Uint8Array.from(atob(Deno.env.get("PHI_KEY") ?? ""), (c) => c.charCodeAt(0));
  if (raw.length !== 32) throw new Error("PHI_KEY secret is missing or not 32 bytes");
  key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return key;
}
export async function encryptPhi(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await getKey(),
      new TextEncoder().encode(plain),
    ),
  );
  return "\\x" + toHex(iv) + toHex(ct);
}
export async function decryptPhi(v: string | null): Promise<string> {
  if (!v) return "";
  const b = fromHex(v.replace(/^\\x/, ""));
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b.slice(0, 12) },
    await getKey(),
    b.slice(12),
  );
  return new TextDecoder().decode(pt);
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
  return new TextDecoder().decode(bytes).replace(/^﻿/, "");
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
function must<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}
const digits = (s: string) => s.replace(/\D/g, "");

async function sampleRows(db: SupabaseClient, runId: string) {
  const rows = must(
    await db
      .from("sample_encounters")
      .select(
        "id,note_status,review_status,stratum,service_type,provider_id,providers(full_name),claims(id,claim_number,dos,patient_account_enc,patient_name_enc,claim_lines(line_no,cpt,modifiers,units))",
      )
      .eq("run_id", runId)
      .order("provider_id")
      .order("pick_rank")
      .order("id"),
    "load sample",
  ) as any[];
  const out = [];
  for (const r of rows) {
    const lines = [...(r.claims?.claim_lines ?? [])].sort(
      (a: any, b: any) => a.line_no - b.line_no,
    );
    out.push({
      encounter_id: r.id,
      dos: r.claims?.dos,
      account: await decryptPhi(r.claims?.patient_account_enc),
      provider: r.providers?.full_name ?? null,
      stratum: r.stratum,
      service_type: r.service_type,
      codes: lines
        .map(
          (l: any) =>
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
      .select("id,run_id,org_id,claims(patient_name_enc)")
      .eq("id", encounterId)
      .single(),
    "load encounter",
  ) as any;
  if (enc.org_id !== orgId) throw new Error("Encounter not found");
  const dl = await db.storage.from("uploads").download(storagePath);
  if (dl.error || !dl.data) throw new Error("Could not read the uploaded note");
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const text = (await extractNoteText(originalName, bytes)).trim();
  if (text.replace(/\s/g, "").length < 40) {
    throw new Error(
      "No readable text found. This looks like a scanned PDF: please upload a text PDF, DOCX or TXT export of the note.",
    );
  }
  const name = await decryptPhi(enc.claims?.patient_name_enc ?? null);
  const file = must(
    await db
      .from("files")
      .insert({
        org_id: orgId,
        uploaded_by: actor,
        storage_path: storagePath,
        original_name: originalName,
        detected_type: "chart_note",
        status: "parsed",
        row_count: 1,
        size_bytes: bytes.length,
      })
      .select("id")
      .single(),
    "register note",
  ) as { id: string };
  must(
    await db
      .from("chart_notes")
      .upsert(
        {
          sample_encounter_id: encounterId,
          org_id: orgId,
          file_id: file.id,
          text_enc: await encryptPhi(text),
          deidentified_enc: await encryptPhi(deidentify(text, name ? [name] : [])),
          ocr_used: false,
          char_count: text.length,
        },
        { onConflict: "sample_encounter_id" },
      ),
    "save note",
  );
  must(
    await db.from("sample_encounters").update({ note_status: "uploaded" }).eq("id", encounterId),
    "update encounter",
  );
  await db
    .from("audit_log")
    .insert({
      actor_id: actor,
      org_id: orgId,
      action: "upload_chart_note",
      entity: "sample_encounters",
      entity_id: encounterId,
    });
  return { encounter_id: encounterId, chars: text.length };
}

/** Bulk upload: match "<account>_<DOS>.pdf" style names (DOS as YYYY-MM-DD, YYYYMMDD or MMDDYYYY). */
export function matchFile(
  fileName: string,
  sample: { encounter_id: string; account: string; dos: string }[],
) {
  const d = digits(fileName);
  return (
    sample.find((s) => {
      const acct = digits(s.account);
      if (!acct || !d.includes(acct)) return false;
      const [y, m, day] = s.dos.split("-");
      return [y + m + day, m + day + y].some((x) => d.replace(acct, "").includes(x));
    }) ?? null
  );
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
  let body: any;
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
      await db
        .from("audit_log")
        .insert({
          actor_id: u.user.id,
          org_id: run.org_id,
          action: "view_sample_list",
          entity: "audit_runs",
          entity_id: run.id,
        });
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
      for (const f of (body.files ?? []) as { storage_path: string; original_name: string }[]) {
        const hit = matchFile(f.original_name, sample);
        if (!hit) {
          results.push({
            file: f.original_name,
            matched: false,
            reason: "No sampled encounter matches this file name",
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
          results.push({ file: f.original_name, matched: true, encounter_id: hit.encounter_id });
        } catch (e) {
          results.push({
            file: f.original_name,
            matched: true,
            encounter_id: hit.encounter_id,
            reason: e instanceof Error ? e.message : "error",
          });
        }
      }
      return json({ results });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error(`tier2 ${body.action} failed: ${msg}`);
    return json({ error: msg }, 400);
  }
}

if (!Deno.env.get("TIER2_TEST")) Deno.serve(handler);
