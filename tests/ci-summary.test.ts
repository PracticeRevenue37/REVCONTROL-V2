import { expect, it } from "vitest";
import summary from "../tools/ci-summary.cjs";
const good = { checks: { result: "success" }, database: { result: "success" }, e2e: { result: "success" }, changes: { result: "success" }, "ai-regression": { result: "skipped" } };
it("fails when required database tests are skipped", () => expect(summary.ciPassed({ ...good, database: { result: "skipped" } }, false)).toBe(false));
it("fails cancelled staging journeys", () => expect(summary.ciPassed({ ...good, e2e: { result: "cancelled" } }, false)).toBe(false));
it("allows AI not required only when change detection succeeds", () => expect(summary.ciPassed(good, false)).toBe(true));
it("requires AI success for prompt changes", () => expect(summary.ciPassed(good, true)).toBe(false));