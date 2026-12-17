import { appealLetterWarnings, correspondenceValid, downloadIdentityValid, downloadLetterData, practiceLetter } from "@/lib/appeals/correspondence";
import { canUseAppeals } from "@/lib/auth-roles";
import { authenticatedSecurity } from "./_shared/security.server";
import { decryptWithKey } from "./_shared/phi-keys.server";
import {
  ambiguousAuthorization,
  authorizationTemplate,
  documentReferenceSafeLetter,
  isAuthorizationBasis,
} from "@/lib/appeals/authorization";
import {
  buildAppealSummaryBox,
  deadlineSafeLetter,
  fillLetter,
  TEMPLATES,
  verifyLetter,
  type AppealSummaryBox,
  type LetterCategory,
  type LetterData,
} from "@/lib/appeals/letters";
import { printedDenialReason } from "@/lib/appeals/correspondence";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f-]{36}$/i;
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
  const practice = db.ctx.role === "practice_owner" || db.ctx.role === "practice_member";
  const { data, error } = await db.db.rpc(practice ? "appeal_letter_source_0186" : "appeal_letter_source", { p_appeal: id } as never);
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

export async function letterPdf(
  _title: string,
  body: string,
  logo?: string,
  summaryBox?: AppealSummaryBox,
  enforceTestLimit = false,
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const { default: regular } = await import("./fonts/baa-regular");
  const { default: heavy } = await import("./fonts/baa-bold");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const font = await pdf.embedFont(bytes(regular), { subset: true, features: { liga: false } });
  const bold = await pdf.embedFont(bytes(heavy), { subset: true, features: { liga: false } });
  const rows = body.replace(/\r\n?/g, "\n").replace(/\t/g, " ").split("\n");
  const chars = new Set(font.getCharacterSet());
  if ([...rows.join("")].some((c) => !chars.has(c.codePointAt(0) ?? 0))) throw new Error("APPEAL_PDF_UNSUPPORTED_CHARACTER");
  const margin = 54, width = 504, size = 10.5, gap = 13, bottom = 54;
  let page = pdf.addPage([612, 792]), y = 738;
  const newPage = () => { page = pdf.addPage([612, 792]); y = 738; };
  const wrap = (row: string, f = font, sz = size, max = width) => {
    const result: string[] = [];
    let line = "";
    for (const word of row.split(/ +/)) {
      if (!word) continue;
      if (line && f.widthOfTextAtSize(`${line} ${word}`, sz) > max) { result.push(line.trim()); line = ""; }
      for (const char of word) {
        if (f.widthOfTextAtSize(line + char, sz) > max) { result.push(line.trim()); line = char; }
        else line += char;
      }
      line += " ";
    }
    if (line.trim()) result.push(line.trim());
    return result;
  };
  let logoWidth = 0;
  if (logo) {
    const image = logo.startsWith("data:image/png;") ? await pdf.embedPng(bytes(logo.split(",")[1] || "")) : await pdf.embedJpg(bytes(logo.split(",")[1] || ""));
    const scale = Math.min(64 / image.width, 52 / image.height);
    logoWidth = image.width * scale + 14;
    page.drawImage(image, { x: margin, y: 750 - image.height * scale, width: image.width * scale, height: image.height * scale });
  }
  const headerEnd = rows.indexOf("");
  const signature = rows.indexOf("Sincerely,");
  let closing = signature - 1;
  while (closing > 0 && !rows[closing]?.trim()) closing--;
  const lastBodyRow = closing;
  while (closing > 0 && rows[closing - 1]?.trim()) closing--;
  let inTable = false;
  let summaryDrawn = false;
  const drawSummaryBox = () => {
    if (!summaryBox || summaryDrawn) return;
    summaryDrawn = true;
    const pairs: [string, string][] = [
      ...(enforceTestLimit ? [["Patient", summaryBox.patient ?? "Not on file"] as [string, string]] : []),
      ["Claim ID", summaryBox.claimId],
      ["Date of service", summaryBox.dos],
      ["Payer", summaryBox.payer],
      ["Denied amount", summaryBox.deniedAmount],
      ["Denial code & reason", summaryBox.denialCodeReason],
    ];
    const argLines = wrap(summaryBox.argument, font, 9.5, width - 20);
    const boxLines = pairs.reduce(
      (n, [, v]) => n + Math.max(1, wrap(v, font, 9.5, width - 150).length),
      0,
    );
    const boxHeight = 24 + boxLines * 12 + 16 + argLines.length * 12 + 12;
    if (enforceTestLimit && (pdf.getPageCount() !== 1 || y - boxHeight < bottom)) throw new Error("APPEAL_PDF_TOO_LONG");
    if (y - boxHeight < bottom) newPage();
    const topY = y + 4;
    page.drawRectangle({
      x: margin,
      y: topY - boxHeight,
      width,
      height: boxHeight,
      color: rgb(0.97, 0.97, 0.97),
      borderColor: rgb(0.45, 0.45, 0.45),
      borderWidth: 0.75,
    });
    let cy = topY - 15;
    page.drawText(enforceTestLimit ? "DISPUTE SUMMARY" : "APPEAL SUMMARY", { x: margin + 10, y: cy, size: 9.5, font: bold });
    cy -= 14;
    for (const [k, v] of pairs) {
      const vLines = wrap(v, font, 9.5, width - 150);
      page.drawText(`${k}:`, { x: margin + 10, y: cy, size: 9, font: bold });
      vLines.forEach((ln, idx) =>
        page.drawText(ln, { x: margin + 140, y: cy - idx * 12, size: 9.5, font }),
      );
      cy -= Math.max(1, vLines.length) * 12;
    }
    cy -= 4;
    page.drawText("Summary argument:", { x: margin + 10, y: cy, size: 9, font: bold });
    cy -= 12;
    for (const ln of argLines) {
      page.drawText(ln, { x: margin + 10, y: cy, size: 9.5, font });
      cy -= 12;
    }
    y = topY - boxHeight - 12;
  };
  for (const [i, row] of rows.entries()) {
    if (signature >= 0 && (i === closing || i === lastBodyRow || i === signature)) {
      const height = rows.slice(i).reduce((sum, r) => sum + (r.trim() ? wrap(r).length * gap : 6), 0);
      if (height <= 684 && y - height < bottom) newPage();
    }
    if (summaryBox && !summaryDrawn && row.startsWith("Re:")) {
      drawSummaryBox();
    }
    if (!row.trim()) {
      if (i === headerEnd && headerEnd > 0) { y -= 3; page.drawLine({ start: { x: margin, y }, end: { x: 540, y }, thickness: 0.6, color: rgb(0.35, 0.35, 0.35) }); y -= 12; }
      y -= inTable ? 18 : 6; inTable = false; continue;
    }
    const match = /^(Patient|Account|Member ID|Patient date of birth|Claim number|Date of service|Procedure|Diagnosis|Billed|Denied|Denial reason|Denial date):\s*(.*)$/.exec(row);
    if (match) {
      const label = match[1] || "", value = match[2] || "Not stated";
      const lines = wrap(value, font, size, width - 156);
      const height = Math.max(1, lines.length) * gap + 3;
      if (y - height < bottom) newPage();
      if (!inTable) page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: 540, y: y + 4 }, thickness: 0.5, color: rgb(0.7, 0.7, 0.7) });
      page.drawText(label, { x: margin + 8, y: y - 9, size: 9.5, font: bold });
      lines.forEach((line, n) => page.drawText(line, { x: margin + 148, y: y - 9 - n * gap, size, font }));
      y -= height;
      page.drawLine({ start: { x: margin, y: y + 4 }, end: { x: 540, y: y + 4 }, thickness: 0.4, color: rgb(0.7, 0.7, 0.7) });
      inTable = true; continue;
    }
    const f = i === 0 || row.startsWith("Re:") ? bold : font;
    const sz = i === 0 ? 15 : row.startsWith("Re:") ? 12 : size;
    const offset = i < headerEnd ? logoWidth : 0;
    for (const line of wrap(row, f, sz, width - offset)) {
      if (y < bottom) newPage();
      page.drawText(line, { x: margin + offset, y, size: sz, font: f });
      y -= i === 0 ? 23 : gap;
    }
  }
  if (enforceTestLimit && summaryBox && !summaryDrawn) throw new Error("APPEAL_PDF_TOO_LONG");
  if (enforceTestLimit && pdf.getPageCount() > 2) throw new Error("APPEAL_PDF_TOO_LONG");
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const text = `Page ${i + 1} of ${pages.length}`;
    p.drawText(text, { x: (612 - font.widthOfTextAtSize(text, 8)) / 2, y: 32, size: 8, font });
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
  const body = (await request.json().catch(() => null)) as {
    action?: string;
    appeal_id?: string;
    appeal_ids?: string[];
    use_ai?: boolean;
    authorization_basis?: unknown;
    correspondence?: Record<string, unknown>;
    text?: unknown;
    letter_category?: unknown;
  } | null;
  const isPracticeRole =
    auth.ctx.role === "practice_owner" || auth.ctx.role === "practice_member";
  const providerEditAction = body?.action === "get_letter" || body?.action === "save_edit";
  const ownLetterAction = ["readiness", "download"].includes(body?.action ?? "");
  let ownTestLetter = false;
  if (isPracticeRole && ownLetterAction && auth.ctx.org_id) {
    const gate = await auth.db.rpc("changes_0186_enabled", { p_org: auth.ctx.org_id } as never);
    ownTestLetter = !gate.error && gate.data === true;
  }
  if (!canUseAppeals(auth.ctx.role) && !(providerEditAction && isPracticeRole) && !ownTestLetter)
    return reply({ error: "Not allowed." }, 403);

  if (body?.action === "get_letter") {
    const id = body.appeal_id;
    if (typeof id !== "string" || !UUID.test(id)) return reply({ error: "Invalid request." }, 400);
    const res = await auth.db.rpc("appeal_letter_editable", { p_appeal: id } as never);
    if (res.error || !res.data) {
      try {
        const s = await source(auth, id, false);
        return reply({
          appeal_id: s.appeal_id,
          letter_category: s.letter_category,
          letter_text: s.letter_text ?? TEMPLATES[s.letter_category],
          editable: true,
          summary: buildAppealSummaryBox(
            s.letter_category,
            s,
            printedDenialReason(s),
          ),
        });
      } catch {
        return reply({ error: "Not allowed." }, 403);
      }
    }
    const d = res.data as Source & { status?: string };
    const cat = (d.letter_category in TEMPLATES ? d.letter_category : "medical_necessity") as LetterCategory;
    const editable = d.status === "draft" || d.status === "not_started";
    let letterText = d.letter_text ?? TEMPLATES[cat];
    let letterUnavailable = false;
    if (!editable) {
      // Read-only view: the merged letter, built with the same steps as the PDF download (placeholders never shown).
      // Same step-up check as download; the PHI read below requires a verified session.
      const stepUp = await auth.db.rpc("security_require_step_up");
      if (stepUp.error) return reply({ error: "Please verify your identity again." }, 403);
      try {
        const full = await source(auth, id, true);
        if (!full.letter_text) {
          letterText = "";
          letterUnavailable = true;
        } else {
          const safeText = deadlineSafeLetter(documentReferenceSafeLetter(full.letter_text), full.appeal_deadline);
          const filled = fillLetter(safeText, full);
          if (verifyLetter(safeText, filled, full).length) {
            letterText = "";
            letterUnavailable = true;
          } else letterText = filled;
        }
      } catch {
        return reply({ error: "Not allowed." }, 403);
      }
    }
    return reply({
      appeal_id: d.appeal_id,
      letter_category: cat,
      letter_text: letterText,
      letter_unavailable: letterUnavailable,
      editable,
      summary: buildAppealSummaryBox(cat, d, printedDenialReason(d)),
    });
  }

  if (body?.action === "save_edit") {
    const id = body.appeal_id;
    if (typeof id !== "string" || !UUID.test(id) || typeof body.text !== "string")
      return reply({ error: "Invalid request." }, 400);
    const rawText = body.text.trim();
    if (rawText.length < 200 || rawText.length > 8000)
      return reply({ error: "Letter wording must be between 200 and 8,000 characters." }, 400);
    const cat =
      typeof body.letter_category === "string" && body.letter_category in TEMPLATES
        ? (body.letter_category as LetterCategory)
        : null;
    let s: Source;
    try {
      const editable = await auth.db.rpc("appeal_letter_editable", { p_appeal: id } as never);
      if (!editable.error && editable.data) {
        s = editable.data as Source;
      } else {
        s = await source(auth, id, false);
      }
    } catch {
      return reply({ error: "Not allowed." }, 403);
    }
    const safe = deadlineSafeLetter(documentReferenceSafeLetter(rawText), s.appeal_deadline);
    const problems = verifyLetter(safe, fillLetter(safe, s), s);
    if (problems.length) return reply({ error: `The letter was rejected: ${problems[0]}` }, 422);
    const rpcRes = await auth.db.rpc("appeal_save_letter_edit", {
      p_appeal: id,
      p_text: safe,
      p_category: cat ?? s.letter_category,
    } as never);
    if (rpcRes.error) {
      if (rpcRes.error.code === "PGRST202" && canUseAppeals(auth.ctx.role)) {
        const fallback = await auth.db.rpc("appeal_save_letter", {
          p_appeal: id,
          p_text: safe,
          p_ai: false,
        } as never);
        if (!fallback.error) return reply({ ok: true });
      }
      const msg =
        rpcRes.error.code === "P0001" &&
        [
          "Letter wording may not contain numbers",
          "Letter text is not valid",
          "Only draft letters can be edited before sending",
          "Not allowed",
        ].includes(rpcRes.error.message)
          ? rpcRes.error.message
          : "Could not save the edited letter.";
      return reply({ error: msg }, 400);
    }
    return reply({ ok: true });
  }

  if (body?.action === "readiness") {
    const id = body.appeal_id;
    if (typeof id !== "string" || !UUID.test(id)) return reply({ error: "Invalid request." }, 400);
    try {
      const s = await source(auth, id, false);
      return reply({ warnings: appealLetterWarnings(s) });
    } catch {
      return reply({ error: "Not allowed." }, 403);
    }
  }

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
      if (!downloadIdentityValid(contact) || appealLetterWarnings(downloadLetterData(s, contact)).length)
        return reply({ error: "Enter Member ID, a valid patient date of birth and the signing provider’s individual NPI for every letter. A group NPI cannot be used. These details are used for this download only." }, 400);
      try {
        const gate = await auth.db.rpc("changes_0186_enabled", { p_org: s.org_id } as never);
        if (gate.error) return reply({ error: "Letter download availability could not be verified." }, 503);
        const summary = buildAppealSummaryBox(
          s.letter_category,
          downloadLetterData(s, contact),
          printedDenialReason(s),
        );
        files[`appeal-${String(n + 1).padStart(3, "0")}-${s.letter_category}.pdf`] =
          await letterPdf(
            "Practice appeal letter",
            practiceLetter(safeText, s, contact),
            contact.practice_logo,
            summary,
            gate.data === true,
          );
      } catch (e) {
        return reply(
          {
            error:
              e instanceof Error && e.message === "APPEAL_PDF_TOO_LONG" ? "Shorten to 2 pages" :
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
