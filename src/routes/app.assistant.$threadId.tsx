import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { ComponentProps } from "react";

/** Chat links to app pages open inside the app; other links open in a new tab. */
function InAppLink({
  href = "",
  children,
  node: _n,
  ...rest
}: ComponentProps<"a"> & { node?: unknown }) {
  if (href.startsWith("/"))
    return (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          window.history.pushState({}, "", href);
          window.dispatchEvent(new PopStateEvent("popstate"));
        }}
        {...rest}
      >
        {children}
      </a>
    );
  return (
    <a href={href} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  );
}
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ClipboardList,
  Compass,
  Copy,
  FileBarChart,
  ImagePlus,
  MessageCircle,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputButton,
  PromptInputSubmit,
  usePromptInputAttachments,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lastTourPage } from "@/components/tour/TourProvider";
import { tourForPath } from "@/lib/tours";
import { BOOKING_URL, SUPPORT_EMAIL } from "@/lib/constants";
import {
  createThread,
  deleteThread,
  loadThreads,
  updateThread,
  type Thread,
} from "@/lib/assistant-threads";
import robot from "@/assets/audit-guide-robot.png";

export const Route = createFileRoute("/app/assistant/$threadId")({
  head: () => ({
    meta: [
      { title: "Audit Guide chat · REVLENS" },
      {
        name: "description",
        content: "REVLENS: Chat with the audit guide about your setup, uploads and report.",
      },
      { property: "og:title", content: "Audit Guide chat · REVLENS" },
      {
        property: "og:description",
        content: "REVLENS: Chat with the audit guide about your setup, uploads and report.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AssistantPage,
});

function AssistantPage() {
  const { threadId } = Route.useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState<Thread[]>(() => loadThreads());
  const refresh = useCallback(
    () => setThreads(loadThreads().sort((a, b) => b.updatedAt - a.updatedAt)),
    [],
  );
  const startNew = () => {
    const t = createThread();
    refresh();
    navigate({ to: "/app/assistant/$threadId", params: { threadId: t.id } });
  };
  const remove = (id: string) => {
    if (!window.confirm("Delete this conversation? This cannot be undone.")) return;
    deleteThread(id);
    refresh();
    if (id === threadId) navigate({ to: "/app/assistant" });
  };
  return (
    <TooltipProvider>
      <div className="audit-guide grid gap-5 lg:grid-cols-[210px_minmax(0,1fr)]">
        <aside className="guide-history flex min-w-0 flex-col">
          <div className="mb-5 hidden items-center gap-2 lg:flex">
            <MessageCircle className="h-5 w-5" />
            <h2 className="!text-base">Your conversations</h2>
          </div>
          <Button onClick={startNew} className="guide-new w-full">
            <Plus className="h-4 w-4" />
            New conversation
          </Button>
          <p className="guide-muted mb-2 mt-5 hidden text-xs font-medium lg:block">RECENT CHATS</p>
          <ul
            aria-label="Conversations"
            className="mt-3 flex gap-2 overflow-x-auto pb-2 lg:mt-0 lg:block lg:space-y-2"
          >
            {threads.map((t) => (
              <li
                key={t.id}
                className={`guide-thread flex min-w-44 items-center lg:min-w-0 ${t.id === threadId ? "guide-thread-active" : ""}`}
              >
                <Link
                  to="/app/assistant/$threadId"
                  params={{ threadId: t.id }}
                  aria-current={t.id === threadId ? "page" : undefined}
                  className="flex min-w-0 flex-1 items-center gap-2 px-3 py-3 no-underline"
                  title={t.title}
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate text-sm">{t.title}</span>
                </Link>
                <Button
                  variant="ghost"
                  onClick={() => remove(t.id)}
                  title="Delete conversation"
                  aria-label={`Delete ${t.title}`}
                  className="guide-icon !p-2"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          <a
            className="guide-muted mt-auto hidden items-center gap-2 pt-6 text-sm lg:flex"
            href={`mailto:${SUPPORT_EMAIL}`}
          >
            <MessageCircle className="h-4 w-4" />
            Contact support
          </a>
        </aside>
        <ChatWindow key={threadId} threadId={threadId} onSaved={refresh} />
      </div>
    </TooltipProvider>
  );
}

const SUGGESTIONS = [
  { title: "Prepare my uploads", text: "Which reports should I upload?", Icon: UploadCloud },
  { title: "Understand my report", text: "Explain my denial rate", Icon: FileBarChart },
  { title: "Complete my setup", text: "Why do I need to sign the BAA?", Icon: ShieldCheck },
  { title: "Fix a mapping issue", text: "What does 'Needs mapping' mean?", Icon: ClipboardList },
];

function ComposerAttachments() {
  const attachments = usePromptInputAttachments();
  return attachments.files.length ? (
    <div className="guide-attachments flex w-full flex-wrap gap-2 p-3" aria-label="Attached images">
      {attachments.files.map((file) => (
        <div
          key={file.id}
          className="guide-attachment flex max-w-full items-center gap-2 rounded-md border p-2"
        >
          <img
            src={file.url}
            alt="Image preview"
            className="h-10 w-10 shrink-0 rounded object-cover"
          />
          <span className="max-w-40 truncate text-sm">{file.filename || "Screenshot"}</span>
          <PromptInputButton
            onClick={() => attachments.remove(file.id)}
            aria-label={`Remove ${file.filename || "image"}`}
            tooltip="Remove image"
          >
            <X className="h-4 w-4" />
          </PromptInputButton>
        </div>
      ))}
    </div>
  ) : null;
}

function AttachImageButton({ busy }: { busy: boolean }) {
  const attachments = usePromptInputAttachments();
  return (
    <PromptInputButton
      disabled={busy}
      onClick={() => attachments.openFileDialog()}
      aria-label="Attach image"
      tooltip="Attach screenshot"
      className="guide-icon"
    >
      <ImagePlus className="h-5 w-5" />
    </PromptInputButton>
  );
}

function SendControl({
  status,
  input,
  stop,
}: {
  status: ReturnType<typeof useChat>["status"];
  input: string;
  stop: () => void;
}) {
  const attachments = usePromptInputAttachments();
  const busy = status === "submitted" || status === "streaming";
  return (
    <PromptInputSubmit
      status={status}
      onStop={stop}
      disabled={!busy && !input.trim() && !attachments.files.length}
      title={busy ? "Stop response" : "Send question"}
      aria-label={busy ? "Stop" : "Send"}
      className="guide-send !h-11 !w-11 !p-0"
    >
      {!busy && <ArrowUp className="h-5 w-5" />}
    </PromptInputSubmit>
  );
}

function ChatWindow({ threadId, onSaved }: { threadId: string; onSaved: () => void }) {
  const initial = useMemo(
    () => loadThreads().find((t) => t.id === threadId)?.messages ?? [],
    [threadId],
  );
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/assistant",
        headers: async (): Promise<Record<string, string>> => {
          const { data } = await supabase.auth.getSession();
          return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
        },
      }),
    [],
  );
  const { messages, sendMessage, status, stop, error } = useChat({
    id: threadId,
    messages: initial,
    transport,
  });
  const [input, setInput] = useState("");
  const [attachmentError, setAttachmentError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const goTour = (href: string) => {
    window.location.assign(href);
  };
  const showOnPage = () => {
    const page = lastTourPage();
    const [path, qs = ""] = page.split("?");
    if (!tourForPath(path, qs ? `?${qs}` : "")) return goTour("/app?tour=welcome");
    goTour(`${page}${page.includes("?") ? "&" : "?"}tour=auto`);
  };
  useEffect(() => {
    if (status === "ready" || status === "error") {
      if (messages.length) {
        updateThread(threadId, messages);
        onSaved();
      }
      const active = document.activeElement;
      if (
        !active ||
        active === document.body ||
        active === taRef.current ||
        active.tagName === "BUTTON"
      )
        taRef.current?.focus();
    }
  }, [status, messages, threadId, onSaved]);

  const sendSuggestion = (text: string) => {
    if (busy) return;
    sendMessage({ text });
    taRef.current?.focus();
  };
  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
    } catch {
      setCopied(null);
    }
  };
  return (
    <section
      className="guide-chat flex min-w-0 flex-col overflow-hidden rounded-lg border"
      aria-label="Audit Guide chat"
    >
      <header className="guide-header flex items-center justify-between gap-3 border-b px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={robot}
            alt=""
            width={1024}
            height={1024}
            className="guide-header-robot h-12 w-12 shrink-0 object-contain"
          />
          <div>
            <h1 className="!text-xl">Audit Guide</h1>
            <p className="guide-muted text-sm">Your billing audit companion</p>
          </div>
        </div>
        <Button
          variant="ghost"
          onClick={() => goTour("/app?tour=welcome")}
          title="Take the guided tour"
          className="guide-tour !px-2 sm:!px-3"
        >
          <Compass className="h-4 w-4" />
          <span className="hidden sm:inline">Guided tour</span>
        </Button>
      </header>
      <Conversation className="min-h-0 flex-1" aria-label="Chat messages">
        <ConversationContent className="gap-6 p-5 sm:p-7">
          {messages.length === 0 && (
            <div className="guide-welcome mx-auto w-full max-w-xl text-center">
              <img
                src={robot}
                alt="Friendly Audit Guide robot waving hello"
                width={1024}
                height={1024}
                className="guide-welcome-robot mx-auto h-40 w-40 object-contain"
              />
              <p className="guide-muted mb-2 text-sm">A little guidance. A clearer next step.</p>
              <h2 className="!text-2xl">Hello! How can I help today?</h2>
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SUGGESTIONS.map(({ title, text, Icon }) => (
                  <Button
                    key={title}
                    variant="secondary"
                    onClick={() => sendSuggestion(text)}
                    className="guide-suggestion !justify-start !whitespace-normal !p-4 !text-left"
                  >
                    <span className="guide-suggestion-icon grid h-9 w-9 shrink-0 place-items-center rounded-md">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">{title}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <Message key={m.id} from={m.role} className="guide-message !max-w-full">
              {m.role === "assistant" && (
                <div className="guide-muted flex items-center gap-2 text-xs font-medium">
                  <img
                    src={robot}
                    alt=""
                    width={1024}
                    height={1024}
                    className="h-7 w-7 object-contain"
                  />
                  Audit Guide
                </div>
              )}
              <MessageContent
                className={m.role === "user" ? "guide-user-message" : "guide-assistant-message"}
              >
                {m.parts.map((p, i) => {
                  if (p.type === "text")
                    return m.role === "user" ? (
                      <p key={i} className="whitespace-pre-wrap break-words">
                        {p.text}
                      </p>
                    ) : (
                      <MessageResponse
                        key={i}
                        linkSafety={{ enabled: false }}
                        components={{ a: InAppLink }}
                      >
                        {p.text}
                      </MessageResponse>
                    );
                  if (p.type === "file" && p.mediaType.startsWith("image/"))
                    return (
                      <img
                        key={i}
                        src={p.url}
                        alt="Attached screenshot"
                        className="my-2 max-h-60 max-w-full rounded-md object-contain"
                      />
                    );
                  return null;
                })}
              </MessageContent>
              {m.role === "assistant" && !(busy && m.id === messages[messages.length - 1]?.id) && (
                <div className="guide-message-actions flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      copyMessage(
                        m.id,
                        m.parts
                          .filter((p) => p.type === "text")
                          .map((p) => p.text)
                          .join("\n"),
                      )
                    }
                    title="Copy answer"
                    aria-label="Copy answer"
                    className="guide-icon !p-2"
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  {copied === m.id && (
                    <span role="status" className="guide-muted text-xs">
                      Copied
                    </span>
                  )}
                  <Button variant="ghost" onClick={showOnPage} className="!px-2 !text-xs">
                    <Compass className="h-4 w-4" />
                    Show me on this page
                  </Button>
                  {BOOKING_URL && (
                    <a
                      className="text-xs"
                      href={BOOKING_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Book a call
                    </a>
                  )}
                </div>
              )}
            </Message>
          ))}
          {(status === "submitted" ||
            (status === "streaming" &&
              !messages[messages.length - 1]?.parts.some((p) => p.type === "text" && p.text))) && (
            <div className="guide-muted text-sm" role="status">
              <Shimmer>Audit Guide is thinking…</Shimmer>
            </div>
          )}
          {(error || attachmentError) && (
            <p role="alert" className="guide-error rounded-md border p-3 text-sm">
              {error?.message || attachmentError}
            </p>
          )}
        </ConversationContent>
        <ConversationScrollButton className="guide-scroll !h-11 !w-11" />
      </Conversation>
      <div className="guide-composer-wrap border-t p-4 sm:px-6">
        <PromptInput
          accept="image/png,image/jpeg,image/webp"
          multiple
          maxFiles={1}
          maxFileSize={4 * 1024 * 1024}
          onError={(e) => setAttachmentError(e.message)}
          className="guide-composer"
          onSubmit={({ text, files }) => {
            if (busy || (!text.trim() && !files.length)) return;
            setAttachmentError("");
            sendMessage({ text: text.trim() || "Please look at this image.", files });
            setInput("");
            taRef.current?.focus();
          }}
        >
          <ComposerAttachments />
          <PromptInputTextarea
            ref={taRef}
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Your question"
            placeholder="Ask about your audit…"
            className="!min-h-16 !max-h-40 !px-4 !py-3"
            onKeyDown={(e) => {
              if (busy && e.key === "Enter" && !e.shiftKey) e.preventDefault();
            }}
          />
          <PromptInputFooter className="!justify-between !px-3 !pb-3">
            <AttachImageButton busy={busy} />
            <SendControl input={input} status={status} stop={stop} />
          </PromptInputFooter>
        </PromptInput>
        <p className="guide-muted mt-3 flex items-center justify-center gap-1.5 text-center text-xs">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Don't share patient names, dates of birth or chart details. Crop or blur screenshots
          first.
        </p>
      </div>
    </section>
  );
}
