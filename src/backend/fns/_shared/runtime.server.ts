// Minimal Deno-compatible runtime so the original edge-function code runs inside
// the app server unchanged. Calls to `/functions/v1/<name>` are routed in-process.
type Handler = (req: Request) => Response | Promise<Response>;

function env(k: string): string | undefined {
  const e = process.env;
  if (k === "SUPABASE_ANON_KEY") return e.SUPABASE_ANON_KEY ?? e.SUPABASE_PUBLISHABLE_KEY;
  return e[k];
}

export function makeDeno() {
  let handler: Handler | undefined;
  const Deno = {
    env: { get: env, set: (_k: string, _v: string) => {} },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  return { Deno, getHandler: () => handler };
}

export async function localFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const s = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const i = s.indexOf("/functions/v1/");
  if (i >= 0) {
    const name = s.slice(i + "/functions/v1/".length).split(/[?/#]/)[0];
    const { runFunction } = await import("../registry.server");
    return runFunction(name, new Request(`http://internal/functions/v1/${name}`, init));
  }
  return fetch(input, init);
}
