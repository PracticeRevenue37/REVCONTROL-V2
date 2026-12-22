import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Inspect the actual menus without importing auth/layout side effects.
function icons(file: string) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && ["NAV", "UNLOCK"].includes(node.name.getText(source))) {
      function collect(value: ts.Node) {
        if (ts.isPropertyAssignment(value) && value.name.getText(source) === "icon")
          found.push(value.initializer.getText(source));
        if (
          ts.isArrayLiteralExpression(value) &&
          /^("\/admin|CODER_WORK_PATHS\[)/.test(value.elements[0]?.getText(source) ?? "")
        )
          found.push(value.elements[2]?.getText(source) ?? "");
        ts.forEachChild(value, collect);
      }
      if (node.initializer) collect(node.initializer);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return found;
}

describe("unique sidebar page icons", () => {
  for (const [file, count] of [
    ["AdminLayout", 20],
    ["PortalLayout", 17],
  ] as const) {
    it(`${file} has no repeated page icon, including conditional entries`, () => {
      const assigned = icons(`src/components/layout/${file}.tsx`);
      expect(assigned).toHaveLength(count);
      expect(new Set(assigned).size).toBe(assigned.length);
    });
  }
});
