// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

// Build identifier stored with each report narrative: the git commit, "-dirty" when tracked files differ from it,
// or "unknown" when git is unavailable. CI may set GIT_COMMIT_SHA or VERCEL_GIT_COMMIT_SHA instead.
function buildId(): string {
  const fromEnv = (process.env.GIT_COMMIT_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "").trim().slice(0, 12);
  if (fromEnv) return fromEnv;
  try {
    const run = (cmd: string) => execSync(cmd, { cwd: process.cwd(), stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const sha = run("git rev-parse --short=12 HEAD");
    return sha && run("git status --porcelain --untracked-files=no") ? `${sha}-dirty` : sha || "unknown";
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: { __APP_BUILD__: JSON.stringify(buildId()) },
    plugins: [{
      name: "email-server-env",
      config: (_config, { mode }) => {
        Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
      },
    }],
    resolve: {
      alias: [
        { find: "entities/lib/decode.js", replacement: fileURLToPath(new URL("./node_modules/entities/lib/decode.js", import.meta.url)) },
        { find: "entities/lib/encode.js", replacement: fileURLToPath(new URL("./node_modules/entities/lib/encode.js", import.meta.url)) },
        { find: /^entities$/, replacement: fileURLToPath(new URL("./node_modules/entities", import.meta.url)) },
      ],
    },
    // Backend connection comes from the project environment (Lovable Cloud).
  },
});
