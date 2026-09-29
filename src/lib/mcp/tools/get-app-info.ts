import { defineTool } from "@lovable.dev/mcp-js";

export default defineTool({
  name: "get_app_info",
  title: "Get app info",
  description: "Return basic information about RCM Audit Lite.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: () => ({
    content: [
      {
        type: "text",
        text: "RCM Audit Lite is a revenue cycle management audit tool. More tools will be added as features are built.",
      },
    ],
  }),
});
