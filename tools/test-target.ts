/** Standalone test tooling only. Never import into the application. */
export function assertTestTarget(env: Record<string, string | undefined> = process.env) {
  assertStaging(env);
  const url = env.TEST_SUPABASE_URL;
  const key = env.TEST_SUPABASE_SERVICE_KEY;
  if (!url || !key)
    throw new Error(
      "BLOCKED: TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_KEY are required; no fallback is allowed.",
    );
  const target = new URL(url);
  if (
    target.protocol !== "https:" ||
    !target.hostname.endsWith(".supabase.co") ||
    target.pathname !== "/" || target.username || target.password || target.search || target.hash
  )
    throw new Error("BLOCKED: Expected a separate hosted test project.");
  const forbidden = ["mcqibmwriatitztyacyd", "nqybanhbkwngworihnfb", "51e0241f-fb2f-410b-8ec9-c7580831a3bf"];
  for (const name of ["SUPABASE_URL", "VITE_SUPABASE_URL", "STAGING_SUPABASE_URL"]) {
    const value = env[name];
    if (value && new URL(value).hostname === target.hostname && name !== "STAGING_SUPABASE_URL")
      throw new Error("BLOCKED: Test target matches an application backend.");
  }
  if (forbidden.some((id) => target.hostname.includes(id)))
    throw new Error("BLOCKED: Known application project is forbidden.");
  if (env.TEST_PROJECT_IS_DISPOSABLE !== "1")
    throw new Error("BLOCKED: Explicit disposable test-project confirmation is required.");
  return { url: target.origin, key };
}

export function assertStaging(env: Record<string, string | undefined> = process.env) {
  if (env.APP_ENV !== "staging") throw new Error("BLOCKED: APP_ENV must be exactly staging.");
}

export function assertTestApp(env: Record<string, string | undefined> = process.env) {
  const target = assertTestTarget(env);
  if (
    !env.TEST_APP_URL ||
    !env.TEST_APP_BACKEND_URL ||
    new URL(env.TEST_APP_BACKEND_URL).origin !== target.url
  )
    throw new Error(
      "BLOCKED: An isolated app explicitly configured for the test backend is required.",
    );
  const app = new URL(env.TEST_APP_URL);
  if (app.username || app.password || app.search || app.hash || app.pathname !== "/")
    throw new Error("BLOCKED: Test app must be a clean origin.");
  if (
    app.protocol !== "https:" &&
    !(app.protocol === "http:" && ["localhost", "127.0.0.1"].includes(app.hostname))
  )
    throw new Error("BLOCKED: Invalid test app URL.");
  if (
    ["rcm-audit.lovable.app", "localhost", "127.0.0.1"].includes(app.hostname) &&
    (app.hostname === "rcm-audit.lovable.app" || app.port === "8080")
  )
    throw new Error("BLOCKED: Production and the current preview are forbidden.");
  if (app.hostname.includes("51e0241f-fb2f-410b-8ec9-c7580831a3bf"))
    throw new Error("BLOCKED: Current application deployments are forbidden.");
  return { ...target, app: app.origin };
}
