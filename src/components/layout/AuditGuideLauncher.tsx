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
  const firstGreeting = useRef(false);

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
    <div className="guide-launcher no-print">
      <div className="guide-launcher-greeting" role="status" aria-live="polite">
        {greeting && (
          <div className="guide-launcher-bubble">
            <p>Hi! Need help with your audit?</p>
            <Button
              type="button"
              variant="ghost"
              className="guide-launcher-close"
              aria-label="Dismiss greeting"
              onClick={() => setGreeting(false)}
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
          setGreeting(false);
          onOpen();
        }}
        aria-label="Open chat assistant"
        className="guide-launcher-button"
      >
        <AuditGuideOrb />
      </Button>
    </div>
  );
}
