import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "@/lib/router-compat";
import { ArrowRight, Compass, Sparkles, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { BOOKING_URL, SUPPORT_EMAIL } from "@/lib/constants";
import { TOURS, isTourDone, markTourDone, tourForPath, type TourStep } from "@/lib/tours";
import { useTheme } from "@/lib/theme";

type Ctx = { start: (tourId?: string | null) => void; pageTour: string | null };
const TourContext = createContext<Ctx>({ start: () => {}, pageTour: null });
export const useTour = () => useContext(TourContext);

/** Last non-assistant page, so the assistant can open "the tour for the page you were on". */
let lastPage = "/app";
export const lastTourPage = () => lastPage;

const SELECTOR = "[data-tour],button,a,label,h2,h3,th,summary,legend";
function visible(el: Element) {
  return (el as HTMLElement).getClientRects().length > 0;
}
function findTarget(s: TourStep): HTMLElement | null {
  if (s.tour) {
    const el = Array.from(document.querySelectorAll(`[data-tour="${s.tour}"]`)).find(visible);
    if (el) return el as HTMLElement;
  }
  if (s.text) {
    const want = s.text.toLowerCase();
    const els = Array.from(document.querySelectorAll(SELECTOR)).filter(
      (e) =>
        !e.closest(".tour-layer") &&
        visible(e) &&
        (e.textContent ?? "").toLowerCase().includes(want),
    );
    // deepest match = the most specific element
    const el = els.find((e) => !els.some((o) => o !== e && e.contains(o)));
    if (el) return el as HTMLElement;
  }
  return null;
}
const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function TourProvider({ children }: { children: ReactNode }) {
  const { appearance } = useTheme();
  const { ctx } = useAuth();
  const userId = ctx?.user_id;
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const [active, setActive] = useState<{ id: string; steps: TourStep[] } | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  const nudged = useRef(new Set<string>());
  const pageTour = tourForPath(pathname, search);
  const pageKey = pathname + search.replace(/[?&]tour=[^&]*/, "");

  useEffect(() => {
    if (!pathname.startsWith("/app/assistant"))
      lastPage = pathname + search.replace(/[?&]tour=[^&]*/, "");
  }, [pathname, search]);

  const start = useCallback(
    (tourId?: string | null) => {
      if (!appearance.tours) return;
      const id = tourId ?? tourForPath(window.location.pathname, window.location.search);
      const tour = id ? TOURS[id] : null;
      if (!tour) return;
      const steps = tour.steps.filter((s) => (!s.tour && !s.text) || findTarget(s));
      setNudge(null);
      setActive({
        id: tour.id,
        steps: steps.length
          ? steps
          : [
              {
                title: tour.name,
                body: "Nothing to point at on this page yet. Once you add data, this tour will show you around.",
              },
            ],
      });
    },
    [appearance.tours],
  );

  const finish = useCallback(() => {
    if (active && userId) markTourDone(active.id, userId);
    setActive(null);
  }, [active, userId]);

  // ?tour=<id> or ?tour=auto, then first-visit auto start
  useEffect(() => {
    if (!userId || !appearance.tours) return;
    const t = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const asked = params.get("tour");
      if (asked) {
        params.delete("tour");
        const qs = params.toString();
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + (qs ? `?${qs}` : ""),
        );
        start(asked === "auto" ? null : asked);
        return;
      }
      const id = tourForPath(window.location.pathname, window.location.search);
      if (id && !isTourDone(id, userId)) start(id);
    }, 900);
    return () => clearTimeout(t);
  }, [pageKey, userId, start, appearance.tours]);

  // "Stuck" nudge: a failed / needs-mapping file, or 60 s on a setup step
  useEffect(() => {
    if (!pageTour || !appearance.tours) return;
    const show = () => {
      if (!nudged.current.has(pageKey) && !document.querySelector(".tour-layer")) {
        nudged.current.add(pageKey);
        setNudge(pageTour);
      }
    };
    const poll = setInterval(() => {
      if (document.querySelector("[data-tour-stuck]")) show();
    }, 2500);
    const idle = pathname === "/app/onboarding" ? setTimeout(show, 60_000) : undefined;
    return () => {
      clearInterval(poll);
      clearTimeout(idle);
      setNudge(null);
    };
  }, [pageKey, pageTour, pathname, appearance.tours]);

  return (
    <TourContext.Provider value={{ start, pageTour }}>
      {children}
      {active && appearance.tours && (
        <TourOverlay
          steps={active.steps}
          onClose={finish}
          onAssistant={() => {
            finish();
            nav("/app/assistant");
          }}
        />
      )}
      {nudge && !active && appearance.tours && (
        <div role="status" className="tour-nudge no-print">
          <button className="tour-nudge-x" onClick={() => setNudge(null)} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
          <p className="font-semibold">Need a hand with this step?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="tour-btn tour-btn-primary" onClick={() => start(nudge)}>
              <Compass className="h-4 w-4" />
              Show me
            </button>
            <button
              className="tour-btn"
              onClick={() => {
                setNudge(null);
                nav("/app/assistant");
              }}
            >
              Ask the assistant
            </button>
          </div>
        </div>
      )}
    </TourContext.Provider>
  );
}

function TourOverlay({
  steps,
  onClose,
  onAssistant,
}: {
  steps: TourStep[];
  onClose: () => void;
  onAssistant: () => void;
}) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vw, setVw] = useState(() => window.innerWidth);
  const pop = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  const step = steps[i];
  const last = i === steps.length - 1;

  useEffect(
    () => () => {
      (returnFocus.current as HTMLElement | null)?.focus?.();
    },
    [],
  );

  useLayoutEffect(() => {
    const el = findTarget(step);
    if (el) el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
    const measure = () => {
      setVw(window.innerWidth);
      setRect(findTarget(step)?.getBoundingClientRect() ?? null);
    };
    measure();
    const t = setTimeout(measure, 450);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    pop.current?.focus();
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (
        e.key === "ArrowRight" ||
        (e.key === "Enter" &&
          !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement))
      ) {
        e.preventDefault();
        if (last) onClose();
        else setI((n) => n + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setI((n) => Math.max(0, n - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, onClose]);

  const sheet = vw < 640;
  const pad = 6;
  const w = 360;
  let style: React.CSSProperties = {};
  let arrow: { side: "top" | "bottom"; left: number } | null = null;
  if (!sheet) {
    if (rect) {
      const below = rect.bottom + 18 + 240 < window.innerHeight;
      const width = Math.min(w, window.innerWidth - 24);
      const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
      style = below
        ? { top: rect.bottom + pad + 14, left, width }
        : { bottom: window.innerHeight - rect.top + pad + 14, left, width };
      arrow = {
        side: below ? "top" : "bottom",
        left: Math.min(Math.max(rect.left + rect.width / 2 - left - 7, 20), width - 34),
      };
    } else style = { top: "50%", left: "50%", width: w, transform: "translate(-50%,-50%)" };
  }
  const radius = (() => {
    const el = rect ? findTarget(step) : null;
    const r = el ? parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 : 0;
    return Math.max(12, Math.min(r + pad, 28));
  })();
  const hole = rect && {
    t: rect.top - pad,
    l: rect.left - pad,
    r: rect.right + pad,
    b: rect.bottom + pad,
  };
  const clip = hole
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${hole.l}px ${hole.t}px, ${hole.r}px ${hole.t}px, ${hole.r}px ${hole.b}px, ${hole.l}px ${hole.b}px, ${hole.l}px ${hole.t}px)`
    : undefined;

  return (
    <div className="tour-layer no-print" role="presentation">
      <div className="tour-dim" style={clip ? { clipPath: clip } : undefined} />
      {rect && (
        <div
          className="tour-spot"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            borderRadius: radius,
          }}
        />
      )}
      <div className="tour-block" onClick={(e) => e.stopPropagation()} />
      <div
        key={i}
        ref={pop}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className={`tour-pop ${sheet ? "tour-sheet" : ""}`}
        style={style}
      >
        {arrow && (
          <span
            aria-hidden
            className={`tour-arrow tour-arrow-${arrow.side}`}
            style={{ left: arrow.left }}
          />
        )}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <p className="text-sm font-medium tour-muted">
              Step {i + 1} of {steps.length}
            </p>
            {steps.length > 1 && (
              <span className="tour-dots" aria-hidden>
                {steps.map((_, n) => (
                  <span key={n} className={`tour-dot ${n === i ? "tour-dot-on" : ""}`} />
                ))}
              </span>
            )}
          </div>
          <button className="tour-x" onClick={onClose} aria-label="Close tour">
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 id="tour-title" className="tour-title mt-3">
          {step.title}
        </h2>
        <p id="tour-body" className="tour-body mt-1">
          {step.body}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {i > 0 && (
            <button className="tour-btn" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          {last ? (
            <button className="tour-btn tour-btn-primary" onClick={onClose}>
              Finish
            </button>
          ) : (
            <button className="tour-btn tour-btn-primary" onClick={() => setI(i + 1)}>
              Next
            </button>
          )}
          {!last && (
            <button className="tour-link ml-auto" onClick={onClose}>
              Skip tour
            </button>
          )}
        </div>
        <div className="tour-foot mt-4 pt-3">
          <button className="tour-ask" onClick={onAssistant}>
            <Sparkles className="h-4 w-4" />
            Still stuck? Ask the assistant
            <ArrowRight className="tour-ask-arrow h-4 w-4" />
          </button>
          {last && (
            <p className="mt-2 text-sm tour-muted">
              Or talk to our team: <a href={`mailto:${SUPPORT_EMAIL}`}>Email support</a>
              {BOOKING_URL && (
                <>
                  {" "}
                  ·{" "}
                  <a href={BOOKING_URL} target="_blank" rel="noopener noreferrer">
                    Book a call
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Show me how" button for page headers; renders only when the page has a tour. */
export function ShowMeHow() {
  const { appearance } = useTheme();
  const { start, pageTour } = useTour();
  if (!pageTour || !appearance.tours) return null;
  return (
    <button
      type="button"
      onClick={() => start(null)}
      className="ui-control ui-secondary inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
    >
      <Compass className="h-4 w-4" />
      Show me how
    </button>
  );
}
