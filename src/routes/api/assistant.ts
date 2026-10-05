import { createFileRoute } from "@tanstack/react-router";
import { createAnthropic } from "@ai-sdk/anthropic";
import { convertToModelMessages, streamText, type UIMessage } from "ai";

const SYSTEM = `You are "Audit Guide", the in-app helper for a free AI-assisted billing and revenue cycle audit platform for medical practices.
Help practice owners and billing staff understand and complete every step: sign-up, practice profile (group NPI, Tax ID last 4, locations, providers, payers), signing the BAA (uploads are blocked until it is signed), the upload center (which reports to export from their PM/EHR system, file status chips Parsing / Needs mapping / Ready / Failed, column mapping), the 10 workflow questions (eligibility checks, prior authorization, credentialing), running the audit, and reading the report (denials, A/R days, net collection rate, underpayments, NCCI edits, E/M distribution, modifier use, exclusion screening, dollar estimates, Tier 2 documentation audit, booking a review call).
If the user sends a screenshot or image, read it carefully and explain what it shows and what to do next.
Be friendly and simple; answer in the same language the user writes in (English, Urdu or Roman Urdu). Use short steps and markdown lists.
Never ask users to paste patient names, dates of birth or other patient details into chat; if they do, remind them not to share patient information here.
Dollar figures in reports are estimates only, not a determination of overpayment. You do not give legal advice or final coding determinations.`;

async function verifyUser(request: Request) {
  const auth = request.headers.get("authorization");
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!auth?.startsWith("Bearer ") || !url || !key) return false;
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: auth } });
  return r.ok;
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await verifyUser(request))) return new Response("Please sign in again.", { status: 401 });
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return new Response("Assistant is not configured.", { status: 500 });
        const { messages } = (await request.json()) as { messages: UIMessage[] };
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
        const result = streamText({
          model: anthropic("anthropic/claude-sonnet-5"),
          system: SYSTEM,
          maxOutputTokens: 4000,
          maxRetries: 0,
          abortSignal: request.signal,
          messages: await convertToModelMessages(messages),
        });
        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onError: (e) => {
            const s = (e as { statusCode?: number })?.statusCode;
            if (s === 429) return "Too many requests right now — please wait a moment and try again.";
            if (s === 402) return "AI credits are used up. Please top up in Settings → Plans & credits.";
            if (s === 403) return "The assistant is not allowed to answer this request.";
            return "Sorry, the assistant could not answer. Please try again.";
          },
        });
      },
    },
  },
});
