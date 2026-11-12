import { GATEWAY_MODEL } from "./_shared/ai-models";
import { authenticatedSecurity, takeRate } from "./_shared/security.server";
import { decryptWithKey } from "./_shared/phi-keys.server";
import {
  ambiguousAuthorization,
  authorizationTemplate,
  documentReferenceSafeLetter,
  isAuthorizationBasis,
} from "@/lib/appeals/authorization";
import {
  checkWording,
  deadlineSafeLetter,
  fillLetter,
  LETTER_LABELS,
  TEMPLATES,
  verifyLetter,
  type LetterCategory,
  type LetterData,
} from "@/lib/appeals/letters";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f-]{36}$/i;
const ROLES = ["practice_owner", "practice_member", "coder", "admin"];
type Source = LetterData & {
  appeal_id: string;
  org_id: string;
  letter_category: LetterCategory;
  letter_text: string | null;
  patient_name_enc: string | null;
  patient_account_enc: string | null;
  phi_key_id: string | null;
};

const SYSTEM = `You improve the wording of a medical claim appeal letter. Rules:
- Keep every {{PLACEHOLDER}} exactly as written, each at least once. Do not invent new placeholders.
- Do not write any digits, amounts, dates, codes, names or numbers of any kind. All facts come from the placeholders.
- Keep it professional, concise and factual. Keep the header block and the signature block.
- Return only the letter text.`;

/** AI sees the template with placeholders only (never claim or patient data). Returns null when AI is off or fails. */
async function improveWording(
  template: string,
  category: LetterCategory,
  signal: AbortSignal,
): Promise<{ text: string | null; note?: string }> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey)
    return { text: null, note: "AI wording is not configured, so the standard template was used." };
  const { createAnthropic } = await import("@ai-sdk/anthropic");
  const { streamText } = await import("ai");
  let runId: string | undefined;
  const anthropic = createAnthropic({
    baseURL: "https://ai.gateway.lovable.dev/v1",
    apiKey,
    headers: { "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: async (input, init) => {
      const h = new Headers(init?.headers);
      if (runId) h.set("X-Lovable-AIG-Run-ID", runId);
      const res = await fetch(input, { ...init, headers: h });
      runId ??= res.headers.get("X-Lovable-AIG-Run-ID") ?? undefined;
      return res;
    },
  });
  try {
    const result = streamText({
      model: anthropic(`anthropic/${GATEWAY_MODEL}`),
      system: SYSTEM,
      maxRetries: 0,
      abortSignal: signal,
      prompt: `Letter type: ${LETTER_LABELS[category]}\n\n${template}`,
    });
    return { text: (await result.text).trim() };
  } catch (e) {
    const s = (e as { statusCode?: number })?.statusCode;
    console.error(JSON.stringify({ fn: "appeals", code: "AI_ERROR", status: s ?? null }));
    return {
      text: null,
      note:
        s === 402
          ? "AI credits are used up, so the standard template was used."
          : "AI wording was unavailable, so the standard template was used.",
    };
  }
}

async function source(
  db: Awaited<ReturnType<typeof authenticatedSecurity>> & object,
  id: string,
  withPatient: boolean,
): Promise<Source> {
  const { data, error } = await db.db.rpc("appeal_letter_source", { p_appeal: id } as never);
  if (error || !data) throw new Error("NOT_ALLOWED");
  const s = data as Source;
  if (withPatient) {
    s.patient_name = await decryptWithKey(s.patient_name_enc, s.phi_key_id);
    s.patient_account = await decryptWithKey(s.patient_account_enc, s.phi_key_id);
  } else {
    s.patient_name = "Patient";
    s.patient_account = "on file";
  }
  return s;
}

export async function letterPdf(title: string, body: string): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const { default: regular } = await import("./fonts/baa-regular");
  const { default: heavy } = await import("./fonts/baa-bold");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(bytes(regular), { subset: true, features: { liga: false } }),
    bold = await pdf.embedFont(bytes(heavy), { subset: true, features: { liga: false } });
  const clean = (t: string) =>
    t
      .replace(/\r\n?/g, "\n")
      .replace(/\t/g, " ")
      .split("")
      .filter((c) => c === "\n" || (c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127))
      .join("");
  let page = pdf.addPage([612, 792]);
  let y = 740;
  page.drawText(clean(title), { x: 56, y, size: 13, font: bold, color: rgb(0.07, 0.07, 0.07) });
  y -= 26;
  const paragraphs = clean(body).split("\n");
  for (const [index, para] of paragraphs.entries()) {
    if (para.trim() === "Sincerely,") {
      const signatureHeight = paragraphs
        .slice(index)
        .reduce(
          (h, row) =>
            h +
            (row.trim() ? Math.max(1, Math.ceil(font.widthOfTextAtSize(row, 10.5) / 500)) * 15 : 8),
          0,
        );
      if (signatureHeight <= 680 && y - signatureHeight < 60) {
        page = pdf.addPage([612, 792]);
        y = 740;
      }
    }
    const words = para.split(" ");
    let line = "";
    const flush = () => {
      if (y < 60) {
        page = pdf.addPage([612, 792]);
        y = 740;
      }
      page.drawText(line, { x: 56, y, size: 10.5, font });
      y -= 15;
      line = "";
    };
    if (!para.trim()) {
      y -= 8;
      continue;
    }
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(next, 10.5) > 500) {
        flush();
        line = w;
      } else line = next;
    }
    if (line) flush();
  }
  pdf.setTitle("Appeal letter");
  pdf.setProducer("REVLENS");
  return pdf.save();
}

const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function handleAppeals(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  if (!ROLES.includes(auth.ctx.role ?? "")) return reply({ error: "Not allowed." }, 403);
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    appeal_id?: string;
    appeal_ids?: string[];
    use_ai?: boolean;
    authorization_basis?: unknown;
  } | null;

  if (body?.action === "generate") {
    const id = body.appeal_id;
    if (typeof id !== "string" || !UUID.test(id)) return reply({ error: "Invalid request." }, 400);
    let s: Source;
    try {
      s = await source(auth, id, false);
    } catch {
      return reply({ error: "Not allowed." }, 403);
    }
    if (s.letter_category === "authorization" && !isAuthorizationBasis(body.authorization_basis))
      return reply(
        { error: "Choose the authorization statement that applies before generating the letter." },
        400,
      );
    const base =
      s.letter_category === "authorization" && isAuthorizationBasis(body.authorization_basis)
        ? authorizationTemplate(body.authorization_basis)
        : TEMPLATES[s.letter_category];
    const template = deadlineSafeLetter(documentReferenceSafeLetter(base), s.appeal_deadline);
    let text = template,
      ai = false,
      note: string | undefined;
    if (body.use_ai && s.letter_category !== "authorization") {
      if (!(await takeRate(`appeal-ai:${auth.user.id}`, 60, 3600)))
        return reply({ error: "Please try again later." }, 429);
      const r = await improveWording(template, s.letter_category, request.signal);
      note = r.note;
      if (r.text) {
        const problem = checkWording(template, r.text);
        if (problem)
          note = `${problem} The AI version was rejected and the standard template was used.`;
        else {
          text = r.text;
          ai = true;
        }
      }
    }
    text = deadlineSafeLetter(text, s.appeal_deadline);
    const problems = verifyLetter(text, fillLetter(text, s), s);
    if (problems.length) return reply({ error: `The letter was rejected: ${problems[0]}` }, 422);
    const saved = await auth.db.rpc("appeal_save_letter", {
      p_appeal: id,
      p_text: text,
      p_ai: ai,
    } as never);
    if (saved.error)
      return reply(
        {
          error:
            saved.error.code === "P0001" &&
            [
              "Letter wording may not contain numbers",
              "Letter text is not valid",
              "Not allowed",
            ].includes(saved.error.message)
              ? saved.error.message
              : "Could not save the letter.",
        },
        400,
      );
    return reply({ ok: true, ai, note: note ?? null });
  }

  // Recovery Autopilot: list the practice's 835 payment lines that match this appeal's claim line.
  if (body?.action === "remit_candidates") {
    const id = body.appeal_id;
    if (typeof id !== "string" || !UUID.test(id)) return reply({ error: "Invalid request." }, 400);
    const list = await auth.db.rpc("appeal_remit_candidates", { p_appeal: id } as never);
    if (list.error) return reply({ error: "Not allowed." }, 403);
    return reply({ ok: true, remits: list.data });
  }

  // Recovery Autopilot: link one 835 payment line as the only proof of recovered dollars.
  if (body?.action === "link_remit") {
    const id = body.appeal_id,
      remit = (body as { remit_id?: string }).remit_id;
    if (typeof id !== "string" || !UUID.test(id) || typeof remit !== "string" || !UUID.test(remit))
      return reply({ error: "Invalid request." }, 400);
    const linked = await auth.db.rpc("appeal_link_remit", {
      p_appeal: id,
      p_remit: remit,
    } as never);
    if (linked.error)
      return reply({ error: "That payment could not be linked to this appeal." }, 422);
    return reply({ ok: true });
  }

  if (body?.action === "download") {
    const ids = Array.isArray(body.appeal_ids) ? body.appeal_ids : [];
    if (!ids.length || ids.length > 100 || !ids.every((i) => typeof i === "string" && UUID.test(i)))
      return reply({ error: "Invalid request." }, 400);
    const stepUp = await auth.db.rpc("security_require_step_up");
    if (stepUp.error) return reply({ error: "Please verify your identity again." }, 403);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const files: Record<string, Uint8Array> = {};
    for (const [n, id] of ids.entries()) {
      let s: Source;
      try {
        s = await source(auth, id, true);
      } catch {
        return reply({ error: "Not allowed." }, 403);
      }
      if (!s.letter_text) return reply({ error: "Generate every selected letter first." }, 400);
      if (s.letter_category === "authorization" && ambiguousAuthorization(s.letter_text))
        return reply(
          {
            error:
              "Regenerate this authorization letter and choose the statement that applies before downloading.",
          },
          422,
        );
      const safeText = deadlineSafeLetter(
        documentReferenceSafeLetter(s.letter_text),
        s.appeal_deadline,
      );
      const filled = fillLetter(safeText, s);
      if (verifyLetter(safeText, filled, s).length)
        return reply(
          { error: "A letter no longer matches the claim data. Generate it again." },
          422,
        );
      files[`appeal-${String(n + 1).padStart(3, "0")}-${s.letter_category}.pdf`] = await letterPdf(
        `Appeal - ${LETTER_LABELS[s.letter_category]}`,
        filled,
      );
      const logged = await supabaseAdmin.from("audit_log").insert({
        actor_id: auth.user.id,
        org_id: s.org_id,
        action: "download_appeal_letter",
        entity: "appeals",
        entity_id: id,
      });
      if (logged.error) return reply({ error: "Download unavailable." }, 503);
    }
    const names = Object.keys(files);
    if (names.length === 1)
      return reply({ filename: names[0], mime: "application/pdf", base64: b64(files[names[0]]) });
    const { zipSync } = await import("fflate");
    return reply({
      filename: "appeal-letters.zip",
      mime: "application/zip",
      base64: b64(zipSync(files)),
    });
  }
  return reply({ error: "Invalid request." }, 400);
}

export const getHandler = () => handleAppeals;
