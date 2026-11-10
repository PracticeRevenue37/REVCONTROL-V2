export const promptModelSource =
  "https://platform.claude.com/docs/en/about-claude/model-deprecations";
export const newPromptModels = ["claude-sonnet-5-5"];
export const modelLifecycles: Record<string, { date: string; kind: "retirement" | "earliest" }> = {
  "claude-sonnet-4-5": { date: "2026-11-30", kind: "retirement" },
  "claude-sonnet-5-5": { date: "2027-09-28", kind: "earliest" },
};
export function validateNewPrompt(model: string, activate: boolean) {
  return !activate && newPromptModels.includes(model);
}
