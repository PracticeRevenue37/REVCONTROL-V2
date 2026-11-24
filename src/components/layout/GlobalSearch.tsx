import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";
import { useAuth } from "@/lib/auth";
import { Modal } from "@/components/ui";
import {
  buildSearchIndex,
  clearRecent,
  groupResults,
  loadRecent,
  saveRecent,
  searchEntries,
  type SearchEntry,
  type WorkspaceNavItem,
} from "@/lib/search-index";

/** Scroll to a deep-linked section after navigation and pulse it for 2 seconds. */
function scrollToAnchor(anchor: string) {
  let attempts = 0;
  const tryScroll = () => {
    const el = document.getElementById(anchor);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.add("search-anchor-pulse");
      window.setTimeout(() => el.classList.remove("search-anchor-pulse"), 2100);
      return;
    }
    attempts += 1;
    if (attempts < 20) window.setTimeout(tryScroll, 100);
  };
  window.setTimeout(tryScroll, 60);
}

/** Bold/orange highlight for the matched letters inside a result title. */
function Highlighted({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const index = q ? text.toLowerCase().indexOf(q) : -1;
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="workspace-search-mark">{text.slice(index, index + q.length)}</mark>
      {text.slice(index + q.length)}
    </>
  );
}

export function GlobalSearch({
  open,
  onClose,
  items,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  items: WorkspaceNavItem[];
  onSignOut: () => void;
}) {
  const nav = useNavigate();
  const { ctx, session } = useAuth();
  const userId = session?.user.id ?? ctx?.user_id;
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  const entries = useMemo(() => buildSearchIndex(items), [items]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 150);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    if (open) {
      setQuery("");
      setDebounced("");
      setActive(0);
      setRecent(loadRecent(userId));
    }
  }, [open, userId]);

  const results = useMemo(
    () => (debounced.trim() ? searchEntries(entries, debounced) : []),
    [entries, debounced],
  );
  const groups = useMemo(() => groupResults(results), [results]);
  const recentEntries = useMemo(
    () => recent.map((id) => entries.find((entry) => entry.id === id)).filter((e): e is SearchEntry => Boolean(e)),
    [recent, entries],
  );
  const quickLinks = useMemo(() => entries.filter((entry) => entry.category === "Pages").slice(0, 4), [entries]);
  // Flat list in render order, so arrow keys match what is on screen.
  const flat = useMemo(
    () => (debounced.trim() ? results : [...recentEntries, ...quickLinks.filter((q) => !recentEntries.some((r) => r.id === q.id))]),
    [debounced, results, recentEntries, quickLinks],
  );
  useEffect(() => setActive(0), [debounced]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (entry: SearchEntry) => {
    saveRecent(userId, entry.id);
    onClose();
    if (entry.action === "signOut") {
      onSignOut();
      return;
    }
    nav(entry.to);
    if (entry.anchor) scrollToAnchor(entry.anchor);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (flat.length) setActive((value) => (value + (event.key === "ArrowDown" ? 1 : -1) + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = flat[active];
      if (entry) choose(entry);
    }
  };

  let rowIndex = -1;
  const renderRow = (entry: SearchEntry) => {
    rowIndex += 1;
    const index = rowIndex;
    const Icon = entry.icon;
    return (
      <button
        key={entry.id}
        type="button"
        role="option"
        aria-selected={index === active}
        data-index={index}
        id={`workspace-search-option-${index}`}
        className="workspace-search-result"
        data-active={index === active}
        onMouseEnter={() => setActive(index)}
        onClick={() => choose(entry)}
      >
        <span className="workspace-search-result-icon">{Icon && <Icon size={17} strokeWidth={1.75} />}</span>
        <span className="workspace-search-result-text">
          <strong>
            <Highlighted text={entry.title} query={debounced} />
          </strong>
          <small>{entry.breadcrumb}</small>
        </span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Search">
      <div className="workspace-search" data-global>
        <Search size={18} aria-hidden="true" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="workspace-search-listbox"
          aria-activedescendant={flat.length ? `workspace-search-option-${Math.min(active, flat.length - 1)}` : undefined}
          aria-label="Search pages, settings and features"
          placeholder="Search pages, settings, features…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {query && (
          <button type="button" className="workspace-search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
            <X size={15} />
          </button>
        )}
        <kbd className="workspace-search-kbd">Esc</kbd>
      </div>
      <div className="workspace-search-results" id="workspace-search-listbox" role="listbox" ref={listRef}>
        {debounced.trim() ? (
          groups.length ? (
            groups.map(([category, categoryEntries]) => (
              <div key={category} className="workspace-search-group">
                <p className="workspace-search-group-label">{category}</p>
                {categoryEntries.map(renderRow)}
              </div>
            ))
          ) : (
            <p className="workspace-search-empty">
              No results for “{debounced.trim()}”. Check the spelling or try another word.
            </p>
          )
        ) : (
          <>
            {recentEntries.length > 0 && (
              <div className="workspace-search-group">
                <p className="workspace-search-group-label">
                  Recent searches
                  <button
                    type="button"
                    className="workspace-search-clear-recent"
                    onClick={() => {
                      clearRecent(userId);
                      setRecent([]);
                    }}
                  >
                    Clear
                  </button>
                </p>
                {recentEntries.map(renderRow)}
              </div>
            )}
            <div className="workspace-search-group">
              <p className="workspace-search-group-label">Quick links</p>
              {quickLinks.filter((q) => !recentEntries.some((r) => r.id === q.id)).map(renderRow)}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
