import { correspondenceValid, practiceLetter } from "@/lib/appeals/correspondence";
import { authenticatedSecurity } from "./_shared/security.server";
import { decryptWithKey } from "./_shared/phi-keys.server";
import {
  ambiguousAuthorization,
  authorizationTemplate,
  documentReferenceSafeLetter,
  isAuthorizationBasis,
} from "@/lib/appeals/authorization";
import {
  deadlineSafeLetter,
  fillLetter,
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

export async function letterPdf(_title: string, body: string): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const { default: regular } = await import("./fonts/baa-regular");
  const { default: heavy } = await import("./fonts/baa-bold");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(bytes(regular), { subset: true, features: { liga: false } }),
    bold = await pdf.embedFont(bytes(heavy), { subset: true, features: { liga: false } });
  const rows = body.replace(/\r\n?/g, "\n").replace(/\t/g, " ").split("\n");
  const chars = new Set(font.getCharacterSet());
  if ([...rows.join("")].some((c) => !chars.has(c.codePointAt(0) ?? 0)))
    throw new Error("APPEAL_PDF_UNSUPPORTED_CHARACTER");
  const width = 504,
    size = 10.5,
    gap = 15,
    bottom = 76;
  let page = pdf.addPage([612, 792]),
    y = 738;
  const newPage = () => {
    page = pdf.addPage([612, 792]);
    y = 738;
  };
  const wrap = (row: string, f = font, sz = size) => {
    const result: string[] = [];
    let line = "";
    for (const word of row.split(/ +/)) {
      if (!word) continue;
      if (line && f.widthOfTextAtSize(`${line} ${word}`, sz) > width) {
        result.push(line);
        line = "";
      }
      // Split exceptionally long unbroken values instead of printing outside the margin.
      for (const char of [...word]) {
        const next = line ? line + char : char;
        if (f.widthOfTextAtSize(next, sz) > width) {
          result.push(line);
          line = char;
        } else line = next;
      }
      line += " ";
    }
    if (line.trim()) result.push(line.trimEnd());
    return result;
  };
  for (const [i, row] of rows.entries()) {
    if (!row.trim()) {
      y -= 6;
      continue;
    }
    const f = i === 0 || row.startsWith("Re:") ? bold : font;
    const sz = i === 0 ? 14 : size;
    if (row.trim() === "Sincerely,") {
      const height = rows
        .slice(i)
        .reduce((sum, r) => sum + (r.trim() ? wrap(r).length * gap : 6), 0);
      if (height <= 662 && y - height < bottom) newPage();
    }
    for (const line of wrap(row, f, sz)) {
      if (y < bottom) newPage();
      page.drawText(line, { x: 54, y, size: sz, font: f, color: rgb(0, 0, 0) });
      y -= i === 0 ? 20 : gap;
    }
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const text = `Page ${i + 1} of ${pages.length}`;
    p.drawText(text, {
      x: (612 - font.widthOfTextAtSize(text, 7)) / 2,
      y: 36,
      size: 7,
      font,
      color: rgb(0, 0, 0),
    });
  });
  pdf.setTitle("Practice appeal letter");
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
    correspondence?: Record<string, unknown>;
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
    let text = template;
    const ai = false;
    const note = body.use_ai
      ? "AI wording is unavailable for payer letters; the confirmed standard template was used."
      : undefined;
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
      const contact = body.correspondence?.[id];
      if (!correspondenceValid(contact) || contact.payer !== s.payer)
        return reply(
          {
            error: "Confirm the practice contact details, letter date and address for this payer.",
          },
          400,
        );
      try {
        files[`appeal-${String(n + 1).padStart(3, "0")}-${s.letter_category}.pdf`] =
          await letterPdf("Practice appeal letter", practiceLetter(safeText, s, contact));
      } catch (e) {
        return reply(
          {
            error:
              e instanceof Error && e.message === "APPEAL_PDF_UNSUPPORTED_CHARACTER"
                ? "A letter character cannot be printed. Check the correspondence details."
                : "This letter cannot use the business-letter layout. Regenerate it before downloading.",
          },
          422,
        );
      }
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
