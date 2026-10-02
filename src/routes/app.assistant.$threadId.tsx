import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Compass, ImagePlus, Plus, Send, Square, Stethoscope, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { lastTourPage } from "@/components/tour/TourProvider";
import { tourForPath } from "@/lib/tours";
import { BOOKING_URL, SUPPORT_EMAIL } from "@/lib/constants";
import { createThread, deleteThread, loadThreads, updateThread, type Thread } from "@/lib/assistant-threads";

export const Route = createFileRoute("/app/assistant/$threadId")({
  head: () => ({ meta: [{ title: "Audit Guide chat · UControl Billing" }, { name: "description", content: "Chat with the audit guide about your setup, uploads and report." }, { property: "og:title", content: "Audit Guide chat · UControl Billing" }, { property: "og:description", content: "Chat with the audit guide about your setup, uploads and report." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: AssistantPage,
});

function AssistantPage() {
  const { threadId } = Route.useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>(() => loadThreads());
  const refresh = () => setThreads(loadThreads().sort((a, b) => b.updatedAt - a.updatedAt));
  const startNew = () => { const t = createThread(); refresh(); navigate({ to: "/app/assistant/$threadId", params: { threadId: t.id } }); };
  const remove = (id: string) => {
    deleteThread(id); refresh();
    if (id === threadId) navigate({ to: "/app/assistant" });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <aside className="rounded-lg border border-slate-200 bg-white p-3">
        <button onClick={startNew} className="mb-3 flex w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
          <Plus className="h-4 w-4" /> New chat
        </button>
        <ul className="flex gap-2 overflow-x-auto lg:block lg:space-y-1">
          {threads.map((t) => (
            <li key={t.id} className={`flex min-w-40 items-center rounded-md lg:min-w-0 ${t.id === threadId ? "bg-brand-50" : "hover:bg-slate-100"}`}>
              <Link to="/app/assistant/$threadId" params={{ threadId: t.id }} className="flex-1 truncate px-2 py-2 text-sm text-slate-700 no-underline">{t.title}</Link>
              <button onClick={() => remove(t.id)} aria-label={`Delete ${t.title}`} className="p-2 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      </aside>
      <ChatWindow key={threadId} threadId={threadId} onSaved={refresh} />
    </div>
  );
}

const SUGGESTIONS = ["Which reports should I upload?", "What does 'Needs mapping' mean?", "Explain my denial rate", "Why do I need to sign the BAA?"];

function ChatWindow({ threadId, onSaved }: { threadId: string; onSaved: () => void }) {
  const initial = useMemo(() => loadThreads().find((t) => t.id === threadId)?.messages ?? [], [threadId]);
  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/assistant",
    headers: async (): Promise<Record<string, string>> => {
      const { data } = await supabase.auth.getSession();
      return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
    },
  }), []);
  const { messages, sendMessage, status, stop, error } = useChat({ id: threadId, messages: initial, transport });
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<FileList | undefined>();
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const goTour = (href: string) => { window.location.assign(href); };
  const showOnPage = () => {
    const page = lastTourPage();
    const [path, qs = ""] = page.split("?");
    if (!tourForPath(path, qs ? `?${qs}` : "")) return goTour("/app?tour=welcome");
    goTour(`${page}${page.includes("?") ? "&" : "?"}tour=auto`);
  };

  useEffect(() => {
    if (status === "ready" || status === "error") { if (messages.length) { updateThread(threadId, messages); onSaved(); } taRef.current?.focus(); }
  }, [status, messages, threadId, onSaved]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, status]);

  const send = (text: string) => {
    if (busy || (!text.trim() && !files?.length)) return;
    sendMessage({ text: text.trim() || "Please look at this image.", files });
    setInput(""); setFiles(undefined); if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <section className="flex h-[calc(100vh-9rem)] min-h-[480px] flex-col rounded-lg border border-slate-200 bg-white">
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-brand-700"><Stethoscope className="h-5 w-5" /></span>
        <div><h1 className="text-base font-semibold">Audit Guide</h1><p className="text-xs text-slate-500">Ask about any step. You can attach screenshots. Don't share patient details.</p></div>
      </header>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="mx-auto max-w-md pt-8 text-center">
            <p className="mb-4 text-slate-600">Hi! I can guide you through setup, uploads, workflow questions and your report.</p>
            <button type="button" onClick={() => goTour("/app?tour=welcome")} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-brand-700 px-4 py-2 text-sm font-medium text-white"><Compass className="h-4 w-4" />Take a 2-minute tour</button>
            <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-full border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">{s}</button>)}</div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[85%] rounded-2xl bg-brand-600 px-4 py-2 text-white" : "max-w-full text-slate-800"}>
              {m.parts.map((p, i) => {
                if (p.type === "text") return m.role === "user" ? <p key={i} className="whitespace-pre-wrap">{p.text}</p> : <div key={i} className="prose prose-sm max-w-none prose-slate"><ReactMarkdown>{p.text}</ReactMarkdown></div>;
                if (p.type === "file" && p.mediaType.startsWith("image/")) return <img key={i} src={p.url} alt="Attached screenshot" className="my-2 max-h-60 rounded-md" />;
                return null;
              })}
              {m.role === "assistant" && !(busy && m.id === messages[messages.length - 1]?.id) && (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <button type="button" onClick={showOnPage} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 font-medium text-brand-800 hover:bg-slate-50"><Compass className="h-4 w-4" />Show me on this page</button>
                  <span className="text-slate-500">Still stuck? <a href={`mailto:${SUPPORT_EMAIL}`}>Email support</a>{BOOKING_URL && <> · <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer">Book a call</a></>}</span>
                </div>
              )}
            </div>
          </div>
        ))}
        {status === "submitted" && <p className="animate-pulse text-sm text-slate-500">Audit Guide is thinking…</p>}
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error.message || "Something went wrong. Please try again."}</p>}
        <div ref={endRef} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-slate-200 p-3">
        {files?.length ? (
          <div className="mb-2 flex items-center gap-2 text-sm text-slate-600">
            <ImagePlus className="h-4 w-4" />{Array.from(files).map((f) => f.name).join(", ")}
            <button type="button" aria-label="Remove image" onClick={() => { setFiles(undefined); if (fileRef.current) fileRef.current.value = ""; }}><X className="h-4 w-4" /></button>
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => setFiles(e.target.files ?? undefined)} />
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="Attach image" className="grid h-10 w-10 flex-none place-items-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50"><ImagePlus className="h-5 w-5" /></button>
          <textarea ref={taRef} autoFocus rows={1} value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
            placeholder="Type your question…" className="max-h-40 min-h-10 flex-1 resize-none rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
          {busy
            ? <button type="button" onClick={() => stop()} aria-label="Stop" className="grid h-10 w-10 flex-none place-items-center rounded-md bg-slate-700 text-white"><Square className="h-4 w-4" /></button>
            : <button type="submit" aria-label="Send" className="grid h-10 w-10 flex-none place-items-center rounded-md bg-brand-600 text-white hover:bg-brand-700"><Send className="h-4 w-4" /></button>}
        </div>
      </form>
    </section>
  );
}
