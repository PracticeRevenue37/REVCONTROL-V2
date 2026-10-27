import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Tabs } from "@/components/ui";
export const Route = createFileRoute("/tabs-check-tmp")({ component: C });
function C() {
  const tabs: [string, string][] = [["summary","Summary"],["findings","Findings"],["underpay","Underpayments"],["denials","Denials"],["ar","A/R aging"],["coding","Coding"],["compare","Comparison"],["plan","Action plan"],["checks","Checks run"]];
  const [t, setT] = useState("summary");
  return <div className="workspace-main" style={{ padding: 24 }}><div className="no-print"><Tabs tabs={tabs} active={t} onChange={setT} /></div><div id="cover" style={{ background: "#111", color: "#fff", height: 300 }}>Cover</div></div>;
}
