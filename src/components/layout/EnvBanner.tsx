import { APP_ENV, IS_PRODUCTION } from "@/lib/app-env";

/** Thin banner on every page outside production (PRD 16.2). Renders nothing in production. */
export function EnvBanner() {
  if (IS_PRODUCTION) return null;
  return (
    <div role="status" className="env-banner" data-env={APP_ENV}>
      STAGING – test data only
    </div>
  );
}
