import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

const SEEN_KEY = "revlens.guide-greeting-seen";

export function AuditGuideOrb({ className = "" }: { className?: string }) {
  return (
    <span className={`guide-orb ${className}`} aria-hidden="true">
      <span className="guide-orb-eye" />
      <span className="guide-orb-eye" />
    </span>
  );
}

export function AuditGuideLauncher({ onOpen }: { onOpen: () => void }) {
  const [greeting, setGreeting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const firstGreeting = useRef(false);
  const launcher = useRef<HTMLDivElement>(null);
  const showGreeting = greeting || hovered || keyboardFocused;

  function dismissGreeting() {
    if (launcher.current?.contains(document.activeElement)) {
      launcher.current.querySelector<HTMLButtonElement>(".guide-launcher-button")?.focus();
    }
    setGreeting(false);
    setHovered(false);
    setKeyboardFocused(false);
  }

  // Once per browser session, ~6 seconds; read storage after hydration.
  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY) && !firstGreeting.current) return;
    firstGreeting.current = true;
    sessionStorage.setItem(SEEN_KEY, "1");
    setGreeting(true);
    const timer = window.setTimeout(() => setGreeting(false), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      ref={launcher}
      className="guide-launcher no-print"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && showGreeting) dismissGreeting();
      }}
    >
      <div className="guide-launcher-greeting" role="status" aria-live="polite">
        {showGreeting && (
          <div className="guide-launcher-bubble">
            <span className="guide-launcher-robot" aria-hidden="true">
              <span className="guide-robot-antenna" />
              <span className="guide-robot-head">
                <span className="guide-robot-face">
                  <span className="guide-robot-eye" />
                  <span className="guide-robot-eye" />
                  <span className="guide-robot-smile" />
                </span>
              </span>
              <span className="guide-robot-hand" />
              <span className="guide-robot-wave"><span /><span /><span /></span>
            </span>
            <p>Hi! Need help with your audit?</p>
            <Button
              type="button"
              variant="ghost"
              className="guide-launcher-close"
              aria-label="Dismiss greeting"
              onClick={dismissGreeting}
            >
              ×
            </Button>
          </div>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        data-tour="help-button"
        onClick={() => {
          dismissGreeting();
          onOpen();
        }}
        onFocus={(event) => setKeyboardFocused(event.currentTarget.matches(":focus-visible"))}
        aria-label="Open chat assistant"
        className="guide-launcher-button"
      >
        <AuditGuideOrb />
      </Button>
    </div>
  );
}
