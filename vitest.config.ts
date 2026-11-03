import { configDefaults, defineConfig } from "vitest/config";
import path from "node:path";

// These three files use bun:test and run with `bun test`, not Vitest.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    exclude: [...configDefaults.exclude, "tests/engine_golden.test.ts", "tests/no-client-run-audit.test.ts", "tests/parsers.test.ts"],
  },
});
