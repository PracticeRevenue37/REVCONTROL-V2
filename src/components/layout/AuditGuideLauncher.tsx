import { useId, useState } from "react";
import { Button } from "@/components/ui";
import robotImg from "@/assets/launcher-reference-robot.png";

export function AuditGuideLauncher({ onOpen }: { onOpen: () => void }) {
  const greetingId = useId();
  const [dismissed, setDismissed] = useState(false);

  return (
    <div
      className="guide-launcher no-print"
      data-dismissed={dismissed}
      onPointerEnter={() => setDismissed(false)}
      onFocus={() => setDismissed(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDismissed(true);
      }}
    >
      <div className="guide-launcher-greeting" id={greetingId} role="tooltip">
        <div className="guide-launcher-bubble">
          <span className="guide-launcher-name">Audit Guide</span>
          <p>Hello! How can I help with your audit today?</p>
        </div>
        <img src={robotImg} alt="" aria-hidden="true" className="guide-launcher-robot" />
      </div>
      <Button
        type="button"
        variant="ghost"
        data-tour="help-button"
        onClick={onOpen}
        aria-label="Open chat assistant"
        aria-describedby={greetingId}
        className="guide-launcher-button"
      >
        <span className="guide-orb" aria-hidden="true">
          <span className="guide-orb-eye" />
          <span className="guide-orb-eye" />
        </span>
      </Button>
    </div>
  );
}
