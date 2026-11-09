import type { UIMessage } from "ai";

export type Thread = { id: string; title: string; updatedAt: number; messages: UIMessage[] };
const KEY = "rcm-assistant-threads";
const MAX_THREADS = 10;

/** Threads live in sessionStorage (gone when the tab closes or the user signs out); screenshots are never stored. */
export function loadThreads(): Thread[] {
  if (typeof window === "undefined") return [];
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* old storage */
  }
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || "[]") as Thread[];
  } catch {
    return [];
  }
}
const stripImages = (messages: UIMessage[]): UIMessage[] =>
  messages.map((m) => {
    if (!m.parts?.some((p) => p.type === "file")) return m;
    const parts = m.parts.filter((p) => p.type !== "file");
    return {
      ...m,
      parts: [...parts, { type: "text", text: "[screenshot sent]" }] as UIMessage["parts"],
    };
  });
export function saveThreads(t: Thread[]) {
  const clean = [...t]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_THREADS)
    .map((x) => ({ ...x, messages: stripImages(x.messages) }));
  try {
    sessionStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    /* storage full */
  }
}
export function clearThreads() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
export function createThread(): Thread {
  const t: Thread = {
    id: crypto.randomUUID().slice(0, 8),
    title: "New chat",
    updatedAt: Date.now(),
    messages: [],
  };
  saveThreads([t, ...loadThreads()]);
  return t;
}
export function updateThread(id: string, messages: UIMessage[]) {
  const all = loadThreads();
  const firstText = messages
    .find((m) => m.role === "user")
    ?.parts.find((p) => p.type === "text") as { text?: string } | undefined;
  const next = all.some((t) => t.id === id)
    ? all
    : [{ id, title: "New chat", updatedAt: Date.now(), messages: [] }, ...all];
  saveThreads(
    next.map((t) =>
      t.id === id
        ? {
            ...t,
            messages,
            updatedAt: Date.now(),
            title:
              t.title === "New chat" && firstText?.text ? firstText.text.slice(0, 40) : t.title,
          }
        : t,
    ),
  );
}
export function deleteThread(id: string) {
  saveThreads(loadThreads().filter((t) => t.id !== id));
}
