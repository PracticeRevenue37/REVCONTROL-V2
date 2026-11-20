import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { createThread, loadThreads } from "@/lib/assistant-threads";

let creating: string | null = null;

export const Route = createFileRoute("/app/assistant/")({
  head: () => ({
    meta: [
      { title: "Audit Guide · REVCONTROL" },
      { name: "description", content: "REVCONTROL: Ask the audit guide for help with any step." },
      { property: "og:title", content: "Audit Guide · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Ask the audit guide for help with any step.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AssistantHome,
});

function AssistantHome() {
  const navigate = useNavigate();
  useEffect(() => {
    const id =
      loadThreads().sort((a, b) => b.updatedAt - a.updatedAt)[0]?.id ??
      (creating ??= createThread().id);
    navigate({ to: "/app/assistant/$threadId", params: { threadId: id }, replace: true });
  }, [navigate]);
  return <p className="text-muted-foreground">Opening your chats…</p>;
}
