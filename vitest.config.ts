export default {
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  test: {
    environment: "node",
    exclude: ["**/node_modules/**", "**/.git/**", "tests/parsers.test.ts", "tests/engine_golden.test.ts", "tests/no-client-run-audit.test.ts"],
  },
};