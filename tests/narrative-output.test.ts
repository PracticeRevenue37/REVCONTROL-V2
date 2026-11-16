import { describe, expect, it } from "vitest";
import {
  aiFailureCode,
  narrativeToolRequest,
  narrativeToolResult,
  SUMMARY_TOOL,
} from "@/lib/ai-output";

const SECRET = "Patient Jane Synthetic owes $999";
const tool = (input: unknown) => ({ type: "tool_use", name: SUMMARY_TOOL, input });
const good = { paragraphs: ["Total opportunity is $4,492."], next_steps: ["Review denials."] };
const codeOf = (data: unknown) => {
  try {
    narrativeToolResult(data);
    return "OK";
  } catch (e) {
    return aiFailureCode(e);
  }
};

describe("report summary structured reply", () => {
  it("requests one strict named tool, auto for Sonnet 5.5 and forced otherwise", () => {
    const a = narrativeToolRequest("claude-sonnet-5-5", "sys", "data");
    expect(a.max_tokens).toBe(2000);
    expect(a.tools).toHaveLength(1);
    expect(a.tools[0]).toMatchObject({ name: SUMMARY_TOOL, strict: true });
    expect(a.tool_choice).toEqual({ type: "auto" });
    expect(narrativeToolRequest("claude-sonnet-4-5", "s", "d").tool_choice).toEqual({
      type: "tool",
      name: SUMMARY_TOOL,
    });
  });
  it("accepts a valid tool reply", () => {
    expect(narrativeToolResult({ stop_reason: "tool_use", content: [tool(good)] })).toEqual(good);
  });
  it("cut off at the length limit -> SUMMARY_TRUNCATED", () => {
    expect(codeOf({ stop_reason: "max_tokens", content: [tool(good)] })).toBe("SUMMARY_TRUNCATED");
  });
  it("prose instead of the tool -> SUMMARY_EXTRA_TEXT", () => {
    expect(codeOf({ stop_reason: "end_turn", content: [{ type: "text", text: "```json" }] })).toBe(
      "SUMMARY_EXTRA_TEXT",
    );
  });
  it("no tool and no text -> SUMMARY_NO_TOOL", () => {
    expect(codeOf({ stop_reason: "end_turn", content: [] })).toBe("SUMMARY_NO_TOOL");
  });
  it("missing, empty or extra fields -> SUMMARY_FIELDS_INVALID", () => {
    expect(codeOf({ content: [tool({ next_steps: [] })] })).toBe("SUMMARY_FIELDS_INVALID");
    expect(codeOf({ content: [tool({ paragraphs: [], next_steps: [] })] })).toBe(
      "SUMMARY_FIELDS_INVALID",
    );
    expect(codeOf({ content: [tool({ ...good, extra: 1 })] })).toBe("SUMMARY_FIELDS_INVALID");
    expect(codeOf({ content: [tool({ paragraphs: ["a"], next_steps: ["1", "2", "3", "4"] })] })).toBe(
      "SUMMARY_FIELDS_INVALID",
    );
  });
  it("never puts reply text into the recorded code or message", () => {
    for (const data of [
      { stop_reason: "end_turn", content: [{ type: "text", text: SECRET }] },
      { content: [tool({ paragraphs: [SECRET], next_steps: [], x: SECRET })] },
    ]) {
      try {
        narrativeToolResult(data);
        throw new Error("should reject");
      } catch (e) {
        expect(aiFailureCode(e)).not.toContain("Jane");
        expect(String((e as Error).message)).not.toContain("Jane");
      }
    }
  });
});
