import { ArrowUpRight } from "lucide-react";
import { LinkButton } from "./Button";
import botImg from "@/assets/assistant-bot.png";

/** Glass-style entry to the Audit Guide, shaped after the pasted glassmorphism CTA
 *  but using the app's brand tokens and the chatbot robot icon. */
export function GlassmorphismCta({ to, label = "Ask the Audit Guide" }: { to: string; label?: string }) {
  return (
    <LinkButton
      to={to}
      className="guide-cta relative isolate inline-flex min-h-12 overflow-hidden !rounded-full !p-[1.5px] text-base font-medium text-white shadow-md transition-all duration-300 hover:scale-105 hover:shadow-[0_0_36px_6px_rgba(16,85,105,0.35)] motion-reduce:transition-none"
    >
      <span className="guide-cta-face relative z-10 inline-flex min-h-11 items-center gap-3 overflow-hidden rounded-full py-1.5 pl-2 pr-4">
        <img
          src={botImg}
          alt=""
          aria-hidden="true"
          className="guide-cta-avatar relative z-10 h-8 w-8 shrink-0 rounded-full object-contain"
        />
        <span className="relative z-10 whitespace-nowrap">{label}</span>
        <span className="guide-cta-arrow relative z-10 ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </span>
    </LinkButton>
  );
}
