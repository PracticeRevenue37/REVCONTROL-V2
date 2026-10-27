import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Tabs } from "@/components/ui";
export const Route = createFileRoute("/tabs-check-tmp")({ component: C });
function C() {
  const tabs: [string, string][] = [["t0","Summary"],["t1","Practice scorecard"],["t2","Where it breaks"],["t3","A/R and revenue cycle"],["t4","Denials"],["t5","Underpayments"],["t6","Coding patterns"],["t7","Bundling and edits"],["t8","Compliance screening"],["t9","Front-end workflow"],["t10","Provider scorecards"],["t11","Recovery and action plan"],["t12","Recommendations"],["t13","All findings"],["t14","Action tracker"],["t15","Our approach"],["t16","Checks run"]];
  const [t, setT] = useState("t0");
  return <div className="workspace-main" style={{ padding: 24 }}><div className="no-print"><Tabs tabs={tabs} active={t} onChange={setT} /></div><div id="cover" style={{ background: "#111", color: "#fff", height: 300 }}>Cover</div></div>;
}
