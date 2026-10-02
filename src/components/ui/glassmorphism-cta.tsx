import { MessageCircleQuestion } from "lucide-react";
import { LinkButton } from "./Button";

/** A direct entry to the existing Audit Guide, not a separate chat session. */
export function GlassmorphismCta({ to, label = "Ask the Audit Guide" }: { to: string; label?: string }) {
  return (
    <LinkButton to={to} className="guide-cta relative min-h-12 gap-2.5 overflow-hidden !rounded-full px-5 text-base shadow-md">
      <MessageCircleQuestion className="relative z-10 h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="relative z-10">{label}</span>
    </LinkButton>
  );
}