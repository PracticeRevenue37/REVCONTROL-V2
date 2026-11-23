import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { usd } from "@/lib/format";
import { useAsync } from "@/lib/hooks";
import { ensureStepUp } from "@/lib/security-client";
import { Button, Input } from "@/components/ui";

/** Admin-only: recovery minimum line, monthly work cap and display-only fee % (authenticator code + reason, logged). */
export function RecoveryLimitsCard({ orgId }: { orgId: string }) {
  const cur = useAsync(
    async () => {
      const { data, error } = await supabase
        .from("recovery_limits")
        .select("min_line_usd,max_lines_month,fee_pct,reason")
        .eq("org_id", orgId)
        .maybeSingle();
      if (error) throw new Error(errorText(error));
      return data;
    },
    [orgId],
  );
  const [f, setF] = useState({ min: "", cap: "", fee: "", reason: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const num = (v: string) => (v.trim() ? Number(v) : null);
  const save = async () => {
    setMsg(null);
    try {
      await ensureStepUp();
      await rpc("admin_set_recovery_limits", {
        p_org: orgId,
        p_min: num(f.min),
        p_cap: num(f.cap),
        p_fee: num(f.fee),
        p_reason: f.reason,
      });
      setMsg("Saved.");
      cur.reload(true);
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  const c = cur.data;
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="font-medium">Recovery limits</p>
      {cur.loading ? (
        <p className="text-slate-600">Loading recovery limits…</p>
      ) : cur.error ? (
        <p className="text-rose-700" role="alert">
          Could not load recovery limits.
        </p>
      ) : (
        <p className="text-slate-600">
          Minimum line {usd(c?.min_line_usd ?? 25)}
          {c?.min_line_usd == null ? " (default)" : ""} · Monthly limit{" "}
          {c?.max_lines_month ?? "none"} · Fee{" "}
          {c?.fee_pct == null ? "not set" : `${c.fee_pct}% (display only)`}
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Input
          aria-label="Minimum line ($)"
          placeholder="Min line $ (25)"
          inputMode="decimal"
          value={f.min}
          onChange={(e) => setF({ ...f, min: e.target.value })}
        />
        <Input
          aria-label="Lines per month"
          placeholder="Lines/month"
          inputMode="numeric"
          value={f.cap}
          onChange={(e) => setF({ ...f, cap: e.target.value })}
        />
        <Input
          aria-label="Fee percent"
          placeholder="Fee %"
          inputMode="decimal"
          value={f.fee}
          onChange={(e) => setF({ ...f, fee: e.target.value })}
        />
      </div>
      <Input
        aria-label="Reason"
        placeholder="Reason (required)"
        value={f.reason}
        onChange={(e) => setF({ ...f, reason: e.target.value })}
      />
      <p className="text-xs text-slate-600">
        Blank fields use the default (no limit, no fee). The fee is shown in the ROI view only and
        is never charged — lawyer review pending.
      </p>
      <Button onClick={save}>Save recovery limits</Button>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
