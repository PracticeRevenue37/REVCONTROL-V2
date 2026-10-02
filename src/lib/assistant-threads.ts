import type { UIMessage } from "ai";

export type Thread = { id: string; title: string; updatedAt: number; messages: UIMessage[] };
const KEY = "rcm-assistant-threads";

export function loadThreads(): Thread[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(KEY) || "[]") as Thread[]; } catch { return []; }
}
export function saveThreads(t: Thread[]) {
  try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* storage full (large images) */ }
}
export function createThread(): Thread {
  const t: Thread = { id: crypto.randomUUID().slice(0, 8), title: "New chat", updatedAt: Date.now(), messages: [] };
  saveThreads([t, ...loadThreads()]);
  return t;
}
export function updateThread(id: string, messages: UIMessage[]) {
  const all = loadThreads();
  const firstText = messages.find((m) => m.role === "user")?.parts.find((p) => p.type === "text") as { text?: string } | undefined;
  const next = all.some((t) => t.id === id) ? all : [{ id, title: "New chat", updatedAt: Date.now(), messages: [] }, ...all];
  saveThreads(next.map((t) => t.id === id ? { ...t, messages, updatedAt: Date.now(), title: t.title === "New chat" && firstText?.text ? firstText.text.slice(0, 40) : t.title } : t));
}
export function deleteThread(id: string) { saveThreads(loadThreads().filter((t) => t.id !== id)); }
