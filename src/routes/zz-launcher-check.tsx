import { createFileRoute } from "@tanstack/react-router";
import { AuditGuideLauncher } from "@/components/layout/AuditGuideLauncher";
export const Route = createFileRoute("/zz-launcher-check")({
  component: () => <div style={{ height: 2000 }}><AuditGuideLauncher onOpen={() => (document.title = "OPENED")} /></div>,
});
