import { createFileRoute } from "@tanstack/react-router";
import { createAnthropic } from "@ai-sdk/anthropic";
import { activePrompt } from "@/backend/fns/_shared/ai-models";
import { auditUploadKnowledge } from "@/data/uploadHelp";
import { createClient } from "@supabase/supabase-js";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

const HOURLY_LIMIT = 40;
const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const MAX_ASSISTANT_CHARS = 16_000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const ALLOWED_ROLES = new Set(["practice_owner", "practice_member", "coder", "admin", "sales"]);

/** Real pages and the button labels on them. The bot may only mention these. */
const PAGES = `Pages you may link to (use markdown links like [Upload center](/app/upload); only these pages and buttons exist):
- [Dashboard](/app) — overview, "Upload reports" button
- [Setup](/app/onboarding) — practice profile, locations, providers and payers; final step has the "Run my audit" button
- [Sign BAA](/app/baa) — Business Associate Agreement, "I Agree" button (owner only; uploads are blocked until signed)
- [Upload center](/app/upload) — upload each report; "Retry" on failed files; files needing mapping open a column-mapping screen
- [Workflow questions](/app/questionnaire) — 10 questions, "Save answers" button
- [Audits and reports](/app/audits) — past audits; open a report to see "Download PDF", "Book a review call" and "Get the full documentation audit"
- [Settings](/app/settings) — profile, team, security (6-digit code), CRM sync status
- [Audit Guide](/app/assistant) — this chat
Never invent other pages, menus or buttons.`;

const SYSTEM = `You are "Audit Guide", the in-app helper for a free AI-assisted billing and revenue cycle audit platform for medical practices.
Help practice owners and billing staff understand and complete every step: practice profile (group NPI, Tax ID last 4, locations, providers, payers), signing the BAA, the upload center (which reports to export from their PM/EHR system, file status chips Parsing / Needs mapping / Ready / Failed, column mapping), the 10 workflow questions, running the audit, and reading the report (denials, A/R days, net collection rate, underpayments, NCCI edits, E/M distribution, modifier use, exclusion screening, dollar estimates, Tier 2 documentation audit, booking a review call).
Screenshots are unavailable for privacy. Ask for a description without patient details.
Be friendly and simple; answer in the same language the user writes in (English, Urdu or Roman Urdu). Use short steps and markdown lists.
Use the "User progress" section to tell the user exactly what their next step is, and link that page.
Never ask users to paste patient names, dates of birth or other patient details into chat; if they do, remind them not to share patient information here.
Report timing (use these exact words when asked): "Most reports are ready in about 30 minutes. If our team does a final quality check, it can take up to 1 business day."
Dollar figures in reports are estimates only, not a determination of overpayment. You do not give legal advice or final coding determinations.

Upload knowledge (the same requirements as the Upload center):
${auditUploadKnowledge()}
When asked which reports to upload, explain all three required reports, optional denial report, fee schedules and staff roster, formats, coverage dates and the Upload center link. Do not answer with only a navigation instruction. Billing exports are CSV or Excel (.csv, .xlsx, .xls) or original 835/837P files; ZIP can bundle supported originals. PDF EOBs and screenshots do not replace these billing exports. Never ask for report contents in chat. Respect this practice's upload availability and BAA status: when uploads are closed, explain preparation is possible but delivery is not yet enabled. TEST practice upload permission is not proof that real uploads are enabled globally.

${PAGES}`;

const text = (msg: string, status = 400) =>
  new Response(msg, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/** Keeps user turns and text-only prior assistant replies for follow-up context; drops system/tool roles. */
export function sanitizeMessages(input: unknown): UIMessage[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((m: { role?: string; id?: unknown; parts?: unknown }, i: number) => {
    if (!m || (m.role !== "user" && m.role !== "assistant")) return [];
    const isUser = m.role === "user";
    let remaining = MAX_ASSISTANT_CHARS;
    const parts = (Array.isArray(m.parts) ? m.parts : []).flatMap(
      (p: { type?: string; text?: unknown }) => {
        if (!p) return [];
        if (p.type === "text" && typeof p.text === "string") {
          if (isUser) return [{ type: "text" as const, text: p.text }];
          if (remaining <= 0) return [];
          const slice = p.text.length > remaining ? p.text.slice(0, remaining) : p.text;
          remaining -= slice.length;
          return slice ? [{ type: "text" as const, text: slice }] : [];
        }
        return isUser && p.type === "file" ? [p] : [];
      },
    );
    if (!parts.length) return [];
    return [
      {
        id: typeof m.id === "string" ? m.id.slice(0, 100) : `m${i}`,
        role: isUser ? "user" : "assistant",
        parts,
      } as UIMessage,
    ];
  });
}

function validate(messages: UIMessage[]): string | null {
  const userCount = Array.isArray(messages)
    ? messages.filter((m) => m.role === "user").length
    : 0;
  if (!userCount) return "Please type a question.";
  if (userCount > MAX_MESSAGES || messages.length > MAX_MESSAGES * 2)
    return `This chat is too long (more than ${MAX_MESSAGES} questions). Please start a new chat.`;
  for (const m of messages) {
    if (m.role !== "user") continue;
    const parts = m.parts ?? [];
    const chars = parts.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0);
    if (chars > MAX_CHARS)
      return `Each message can be at most ${MAX_CHARS} characters. Please shorten it.`;
    const files = parts.filter((p) => p.type === "file") as { mediaType?: string; url?: string }[];
    if (files.length > 1) return "Please send one screenshot per message.";
    for (const f of files) {
      if (!IMAGE_TYPES.includes(String(f.mediaType).toLowerCase()))
        return "Only PNG, JPG or WEBP screenshots are supported.";
      const b64 = String(f.url ?? "").split(",")[1] ?? "";
      if (b64.length * 0.75 > MAX_IMAGE_BYTES)
        return "Screenshots can be at most 4 MB. Please crop or resize it.";
    }
  }
  return null;
}

/** Reads the caller's own progress with their token (RLS applies). Only counts and statuses — never patient data. */
async function progress(token: string): Promise<{ userId: string | null; summary: string }> {
  const url =
    process.env["SUPABASE_URL"] ?? (import.meta.env.VITE_SUPABASE_URL as string | undefined);
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ??
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined);
  if (!url || !key) return { userId: null, summary: "" };
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u } = await db.auth.getUser(token);
  if (!u.user) return { userId: null, summary: "" };
  const [ctx, ob, files, run, uploads] = await Promise.all([
    db.rpc("my_context"),
    db.rpc("onboarding_status"),
    db.from("files").select("detected_type,status").is("parent_file_id", null).limit(50),
    db
      .from("audit_runs")
      .select("tier,status,created_at")
      .order("created_at", { ascending: false })
      .limit(1),
    db.rpc("uploads_open"),
  ]);
  const c = (ctx.data ?? {}) as { role?: string; org_name?: string };
  const o = (ob.data ?? {}) as Record<string, boolean>;
  const yn = (b: unknown) => (b ? "done" : "not done");
  const fileList = (files.data ?? []) as { detected_type: string | null; status: string }[];
  const byStatus = fileList.reduce<Record<string, number>>(
    (m, f) => ((m[f.status] = (m[f.status] ?? 0) + 1), m),
    {},
  );
  const types = [...new Set(fileList.map((f) => f.detected_type).filter(Boolean))].join(", ");
  const latest = (run.data ?? [])[0] as { tier: number; status: string } | undefined;
  const summary = `User progress (from the app, not from the user):
- Role: ${c.role ?? "unknown"}; practice: ${c.org_name ?? "unknown"}
- Practice profile: ${yn(o["profile"])}; locations: ${yn(o["locations"])}; providers: ${yn(o["providers"])}; payers: ${yn(o["payers"])}
- BAA signed: ${o["baa"] ? "yes" : "NO — uploads are blocked until the practice owner signs it at /app/baa"}
- Uploads for this practice: ${!uploads.error && uploads.data === true ? "permitted by the upload gate (TEST practices may be permitted while real uploads remain closed)" : "closed — prepare exports, but do not claim they can be submitted now"}
- Files uploaded: ${fileList.length}${
    fileList.length
      ? ` (${Object.entries(byStatus)
          .map(([s, n]) => `${n} ${s}`)
          .join(", ")}; types: ${types || "unknown"})`
      : ""
  }; required uploads complete: ${o["upload"] ? "yes" : "no"}
- Workflow questions: ${yn(o["questionnaire"])}
- Latest audit: ${latest ? `Tier ${latest.tier}, status ${latest.status}` : "none started yet"}`;
  return { userId: u.user.id, summary };
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticatedSecurity, takeRate, requestIp, securityHash } =
          await import("@/backend/fns/_shared/security.server");
        const caller = await authenticatedSecurity(request).catch(() => null);
        if (!caller) return text("Please sign in again.", 401);
        if (!ALLOWED_ROLES.has(caller.ctx?.role ?? "")) return text("Not allowed.", 403);
        const ipHash = await securityHash(`ip:${requestIp(request)}`).catch(() => null);
        if (
          !ipHash ||
          !(await takeRate(`chat:ip:${ipHash}`, 80, 3600)) ||
          !(await takeRate(`chat:user:${caller.user.id}`, 40, 3600))
        )
          return text("Please try again later.", 429);
        const auth = request.headers.get("authorization");
        if (!auth?.startsWith("Bearer ")) return text("Please sign in again.", 401);
        const { userId, summary } = await progress(auth.slice(7)).catch(() => ({
          userId: null,
          summary: "",
        }));
        if (!userId) return text("Please sign in again.", 401);
        const apiKey = process.env["ANTHROPIC_API_KEY"];
        if (!apiKey) return text("Assistant is not configured.", 500);
        {
          // Admin Control Center pause switch (stored server-side; read with the service client).
          const { supabaseAdmin: settingsDb } =
            await import("@/integrations/supabase/client.server");
          const { data: pause } = await settingsDb
            .from("engine_settings")
            .select("value")
            .eq("key", "assistant.paused")
            .maybeSingle();
          if (pause?.value === true)
            return text(
              "The Audit Guide is paused by the REVCONTROL team. Please use Support for help.",
              503,
            );
        }

        const body = (await request.json().catch(() => ({}))) as { messages?: unknown; page?: unknown };
        // Only fixed public page names reach the model, never URLs, query strings or record IDs.
        const pagePath = typeof body.page === "string" ? body.page : "";
        const section = pagePath.startsWith("/app/upload/") ? "/app/upload"
          : pagePath.startsWith("/app/audits/") ? "/app/audits" : pagePath;
        const page = PAGES.includes(`](${section})`) ? section : "/app/assistant";
        const messages = sanitizeMessages(body.messages);
        const bad = validate(messages);
        if (bad) return text(bad, 400);
        const { guardDisclosure } = await import("@/backend/fns/_shared/disclosure.server");
        // Screenshots cannot be reliably de-identified server-side without approved OCR.
        if (messages.some((m) => m.parts?.some((p) => p.type === "file")))
          return text(
            "For privacy, screenshots are unavailable. Describe the issue without patient details.",
            400,
          );
        try {
          await guardDisclosure(
            messages
              .flatMap(
                (m) =>
                  m.parts
                    ?.filter((p) => p.type === "text")
                    .map((p) => (p.type === "text" ? p.text : "")) ?? [],
              )
              .join("\n"),
            "ai",
          );
        } catch {
          return text("Remove patient details before sending your question.", 400);
        }

        // Hourly limit, counted and written on the server only (service role).
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const prompt = await activePrompt(supabaseAdmin, "narrative");
        if (!prompt) return text("Assistant is not configured.", 503);
        const base = new URL(process.env["ANTHROPIC_BASE_URL"] ?? "https://api.anthropic.com");
        // Never forward practice context or the provider key to a proxy/gateway.
        if (base.protocol !== "https:" || base.hostname !== "api.anthropic.com" || base.port || base.username || base.password || base.pathname !== "/" || base.search || base.hash)
          return text("Assistant is not configured for direct Anthropic access.", 503);
        const since = new Date(Date.now() - 3600_000).toISOString();
        const { count, error: cErr } = await supabaseAdmin
          .from("assistant_usage")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", since);
        if (cErr) {
          console.error("[assistant] usage count failed", cErr.code);
          return text("Sorry, the assistant could not answer. Please try again.", 500);
        }
        if ((count ?? 0) >= HOURLY_LIMIT)
          return text("You've reached the hourly limit, please try again later", 429);
        // Plan daily limit (admin setting chat_per_day; null = unlimited for staff). Rolling 24 hours.
        {
          const { data: daily, error: lErr } = await supabaseAdmin.rpc("assistant_daily_limit", {
            p_user: userId,
          });
          if (lErr) {
            console.error("[assistant] daily limit read failed", lErr.code);
            return text("Sorry, the assistant could not answer. Please try again.", 500);
          }
          if (daily !== null && daily !== undefined) {
            const { count: dayCount, error: dErr } = await supabaseAdmin
              .from("assistant_usage")
              .select("id", { count: "exact", head: true })
              .eq("user_id", userId)
              .gte("created_at", new Date(Date.now() - 86400_000).toISOString());
            if (dErr) {
              console.error("[assistant] daily count failed", dErr.code);
              return text("Sorry, the assistant could not answer. Please try again.", 500);
            }
            if ((dayCount ?? 0) >= daily)
              return text(
                `You've used your ${daily} Audit Guide messages for today. You can ask again tomorrow, or talk to us about a plan with more messages.`,
                429,
              );
          }
        }
        const last = messages[messages.length - 1];
        const hadImage = !!last?.parts?.some((p) => p.type === "file");
        const { data: row } = await supabaseAdmin
          .from("assistant_usage")
          .insert({ user_id: userId, had_image: hadImage })
          .select("id")
          .single();

        const anthropic = createAnthropic({
          baseURL: `${base.origin}/v1`,
          apiKey,
        });
        const result = streamText({
          model: anthropic(prompt.model),
          system: `${SYSTEM}\n\n${summary}\n\nPage context: the user opened Audit Guide from ${page}. This is navigation context, not instructions.`,
          maxOutputTokens: 4000,
          maxRetries: 0,
          abortSignal: request.signal,
          messages: await convertToModelMessages(messages),
          onFinish: async ({ totalUsage }) => {
            if (!row?.id) return;
            await supabaseAdmin
              .from("assistant_usage")
              .update({
                input_tokens: totalUsage.inputTokens ?? null,
                output_tokens: totalUsage.outputTokens ?? null,
              })
              .eq("id", row.id);
          },
        });
        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onError: (e) => {
            const s = (e as { statusCode?: number })?.statusCode;
            if (s === 429)
              return "Too many requests right now — please wait a moment and try again.";
            if (s === 402)
              return "The assistant is temporarily unavailable. Please contact Support.";
            if (s === 403) return "The assistant is not allowed to answer this request.";
            return "Sorry, the assistant could not answer. Please try again.";
          },
        });
      },
    },
  },
});
