import { Link } from "@tanstack/react-router";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link to="/" className="text-lg font-semibold tracking-tight text-foreground">
          RCM Audit <span className="text-primary">Platform</span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-4">
          <Link to="/sample-report" className="hidden px-2 py-2 text-base font-medium text-foreground hover:text-primary sm:inline">
            Sample report
          </Link>
          <Link to="/login" className="px-2 py-2 text-base font-medium text-foreground hover:text-primary">
            Log in
          </Link>
          <Link
            to="/free-audit"
            className="rounded-md bg-primary px-4 py-2 text-base font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Free audit
          </Link>
        </nav>
      </div>
    </header>
  );
}

export const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-3 text-base text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/30";
export const labelClass = "mb-1.5 block text-base font-medium text-foreground";
export const primaryBtn =
  "inline-flex w-full items-center justify-center rounded-md bg-primary px-6 py-3.5 text-lg font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60";

export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already exists"))
    return "An account with this email already exists. Try logging in instead.";
  if (m.includes("invalid login")) return "That email and password don't match. Please try again.";
  if (m.includes("email not confirmed")) return "Please confirm your email first — check your inbox for the link.";
  if (m.includes("password") && (m.includes("least") || m.includes("short") || m.includes("weak")))
    return "Please choose a stronger password (at least 8 characters).";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Please wait a minute and try again.";
  if (m.includes("invalid") && m.includes("email")) return "Please enter a valid email address.";
  if (m.includes("fetch") || m.includes("network")) return "We couldn't reach the server. Check your connection and try again.";
  return message;
}
