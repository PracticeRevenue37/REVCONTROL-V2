import { MessageCircleQuestion, ArrowUpRight } from "lucide-react";
import { LinkButton } from "./Button";

/** A direct entry to the existing Audit Guide, not a separate chat session. */
export function GlassmorphismCta({ to, label = "Ask the Audit Guide" }: { to: string; label?: string }) {
  return (
    <LinkButton to={to} className="guide-cta relative min-h-12 overflow-hidden !rounded-full !p-[2px] text-base shadow-md">
      <span className="guide-cta-face relative z-10 inline-flex min-h-11 items-center gap-3 rounded-full px-3 py-1.5">
        <span className="guide-cta-avatar inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full" aria-hidden="true"><MessageCircleQuestion className="h-[18px] w-[18px]" /></span>
        <span className="whitespace-nowrap">{label}</span>
        <span className="guide-cta-arrow ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full" aria-hidden="true"><ArrowUpRight className="h-4 w-4" /></span>
      </span>
    </LinkButton>
  );
}