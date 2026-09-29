import { defineMcp } from "@lovable.dev/mcp-js";
import getAppInfoTool from "./tools/get-app-info";

export default defineMcp({
  name: "rcm-audit-lite",
  title: "RCM Audit Lite",
  version: "0.1.0",
  instructions: "Tools for RCM Audit Lite. Use `get_app_info` to learn about the app and verify connectivity.",
  tools: [getAppInfoTool],
});
