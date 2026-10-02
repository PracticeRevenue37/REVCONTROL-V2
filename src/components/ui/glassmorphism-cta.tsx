import type { ReactNode } from "react";
import { ArrowUpRight, UploadCloud } from "lucide-react";
import { LinkButton } from "./Button";
import chatImg from "@/assets/chat-guide.png";

/** Glass-style CTA shaped after the pasted glassmorphism design, using the app's
 *  brand tokens. `icon` swaps the avatar image (defaults to the chatbot icon). */
export function GlassmorphismCta({
  to,
  label = "Ask the Audit Guide",
  icon,
}: {
  to: string;
  label?: string;
  icon?: "chat" | "upload";
}) {
  const avatar: ReactNode =
    icon === "upload" ? (
      <span
        className="guide-cta-avatar relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-heading"
        aria-hidden="true"
      >
        <UploadCloud className="h-4 w-4" />
      </span>
    ) : (
      <img
        src={chatImg}
        alt=""
        aria-hidden="true"
        className="guide-cta-avatar relative z-10 h-8 w-8 shrink-0 rounded-full object-contain"
      />
    );
  return (
    <LinkButton
      to={to}
      className="guide-cta relative isolate inline-flex min-h-12 overflow-hidden !rounded-full !p-[1.5px] text-base font-medium text-white shadow-md transition-all duration-300 hover:scale-105 hover:shadow-[0_0_36px_6px_rgba(16,85,105,0.35)] motion-reduce:transition-none"
    >
      <span className="guide-cta-face relative z-10 inline-flex min-h-11 items-center gap-3 overflow-hidden rounded-full py-1.5 pl-2 pr-4">
        {avatar}
        <span className="relative z-10 whitespace-nowrap">{label}</span>
        <span className="guide-cta-arrow relative z-10 ml-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </span>
    </LinkButton>
  );
}
