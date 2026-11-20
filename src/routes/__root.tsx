import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import workspaceCss from "../workspace-theme.css?url";
import publicCss from "../public-polish.css?url";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { LinkButton } from "@/components/ui";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider } from "@/lib/auth";
import { ThemeProvider } from "@/lib/theme";
import { StepUpProvider } from "@/components/security/StepUpProvider";
import { Toaster } from "sonner";
import { EnvBanner } from "@/components/layout/EnvBanner";
import { THEME_PREPAINT_SCRIPT } from "@/lib/theme-prepaint";
import { installBrowserErrorTracking, reportBrowserError } from "@/lib/observability/browser";
import { enforceTagScope } from "@/lib/tracking";

function NotFoundComponent() {
  useEffect(() => {
    document.title = "Page not found · REVCONTROL";
  }, []);
  return (
    <PublicLayout>
      <div className="site-page not-found-page">
        <p className="site-eyebrow">[ 404 ]</p>
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <LinkButton to="/">
            Go home
          </LinkButton>
        </div>
      </div>
    </PublicLayout>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    reportBrowserError(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "REVCONTROL · Free Revenue Cycle Audit" },
      {
        name: "description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { name: "author", content: "REVCONTROL by UControl Billing" },
      { property: "og:title", content: "REVCONTROL · Free Revenue Cycle Audit" },
      {
        property: "og:description",
        content:
          "REVCONTROL: Upload your practice's billing reports and get a free, scored revenue cycle audit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "stylesheet", href: workspaceCss },
      { rel: "stylesheet", href: publicCss },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
      { rel: "icon", href: "/favicon.ico?v=revcontrol-2", sizes: "any" },
      { rel: "icon", href: "/favicon-32x32.png?v=revcontrol-2", type: "image/png", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=revcontrol-2", sizes: "180x180" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@500&family=Source+Serif+4:wght@600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_PREPAINT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="bg-page text-ink antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    installBrowserErrorTracking();
  }, []);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    enforceTagScope(pathname);
  }, [pathname]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AuthProvider>
        <ThemeProvider>
          <StepUpProvider>
            <EnvBanner />
            <Outlet />
            <Toaster className="unified-toaster" />
          </StepUpProvider>
        </ThemeProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
