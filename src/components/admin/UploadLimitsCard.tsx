import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { errorText, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { Button, Input } from "@/components/ui";

type Limits = {
  max_batch_files: number;
  max_batch_bytes: number;
  max_daily_files: number;
  used_today: number;
  reserved: number;
};

/** Admin-only: raise or reset one practice's upload limits (authenticator code + reason, written to the activity log). */
export function UploadLimitsCard({ orgId }: { orgId: string }) {
  const cur = useAsync(async () => {
    const [{ data: l, error }, { data: o }] = await Promise.all([
      supabase.rpc("upload_limits", { p_org: orgId }).single<Limits>(),
      supabase
        .from("upload_limit_overrides")
        .select("reason,set_at")
        .eq("org_id", orgId)
        .maybeSingle(),
    ]);
    if (error) throw error;
    return { l: l!, o };
  }, [orgId]);
  const [f, setF] = useState({ files: "", mb: "", daily: "", reason: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const num = (v: string) => (v.trim() ? Number(v) : null);
  const save = async (reset: boolean) => {
    setMsg(null);
    try {
      await rpc("admin_set_upload_limits", {
        p_org: orgId,
        p_batch_files: reset ? null : num(f.files),
        p_batch_mb: reset ? null : num(f.mb),
        p_daily_files: reset ? null : num(f.daily),
        p_reason: f.reason,
      });
      setMsg("Saved.");
      cur.reload(true);
    } catch (e) {
      setMsg(errorText(e));
    }
  };
  const l = cur.data?.l;
  return (
    <div className="mt-3 space-y-2 text-sm">
      <p className="font-medium">Upload limits</p>
      {cur.loading ? (
        <p className="text-slate-600">Loading upload limits…</p>
      ) : cur.error ? (
        <p className="text-rose-700" role="alert">
          Could not load upload limits.
        </p>
      ) : l ? (
        <p className="text-slate-600">
          Per upload: {l.max_batch_files} files, {Math.round(l.max_batch_bytes / 1048576)} MB · Per
          day: {l.max_daily_files} files ({l.used_today} used in the last 24 hours)
          {cur.data?.o ? ` · custom: ${cur.data.o.reason}` : " · default"}
        </p>
      ) : null}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Input
          aria-label="Files per upload"
          placeholder="Files/upload"
          inputMode="numeric"
          value={f.files}
          onChange={(e) => setF({ ...f, files: e.target.value })}
        />
        <Input
          aria-label="MB per upload"
          placeholder="MB/upload"
          inputMode="numeric"
          value={f.mb}
          onChange={(e) => setF({ ...f, mb: e.target.value })}
        />
        <Input
          aria-label="Files per day"
          placeholder="Files/day"
          inputMode="numeric"
          value={f.daily}
          onChange={(e) => setF({ ...f, daily: e.target.value })}
        />
      </div>
      <Input
        aria-label="Reason"
        placeholder="Reason (required)"
        value={f.reason}
        onChange={(e) => setF({ ...f, reason: e.target.value })}
      />
      <div className="flex gap-2">
        <Button onClick={() => save(false)}>Save limits</Button>
        <Button variant="secondary" onClick={() => save(true)}>
          Reset to default
        </Button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
