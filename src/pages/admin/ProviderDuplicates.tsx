import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { ensureStepUp } from "@/lib/security-client";
import { Alert, Button, Card, Loadable, Modal, PageHeader } from "@/components/ui";

type Row = {
  org_id: string;
  org_name: string;
  npi: string;
  provider_id: string;
  full_name: string;
  claim_count: number;
};
type Group = { key: string; org_name: string; npi: string; rows: Row[] };

export function groupDuplicates(rows: Row[]): Group[] {
  const m = new Map<string, Group>();
  for (const r of rows) {
    const key = `${r.org_id}:${r.npi}`;
    if (!m.has(key)) m.set(key, { key, org_name: r.org_name, npi: r.npi, rows: [] });
    m.get(key)!.rows.push(r);
  }
  return [...m.values()];
}

/** Admin cleanup: providers sharing one NPI inside a practice. Merging moves every claim to the kept record. */
export default function ProviderDuplicates() {
  const list = useAsync(async () => {
    const { data, error } = await supabase.rpc("admin_provider_duplicates" as never);
    if (error) throw new Error("Could not load duplicates.");
    return groupDuplicates((data ?? []) as unknown as Row[]);
  }, []);
  const [merge, setMerge] = useState<{ keep: Row; remove: Row } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!merge) return;
    const m = merge;
    setMerge(null);
    setBusy(true);
    try {
      await ensureStepUp();
      const { data, error } = await supabase.rpc(
        "admin_merge_providers" as never,
        { p_keep: m.keep.provider_id, p_remove: m.remove.provider_id } as never,
      );
      if (error) throw error;
      toast.success(
        `Merged “${m.remove.full_name}” into “${m.keep.full_name}” (${(data as unknown as { moved: number })?.moved ?? 0} records moved).`,
      );
      list.reload(true);
    } catch (e) {
      toast.error(
        e instanceof Error && e.message === "Verification cancelled."
          ? "Merge cancelled."
          : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHeader
        title="Duplicate providers"
        subtitle="Providers that share one NPI in the same practice. Merge them so claims count once."
      />
      <Loadable state={list}>
        {(groups) =>
          groups.length === 0 ? (
            <Alert kind="success">No duplicate providers found.</Alert>
          ) : (
            <div className="space-y-4">
              {groups.map((g) => {
                const keep = [...g.rows].sort((a, b) => b.claim_count - a.claim_count)[0]!;
                return (
                  <Card
                    key={g.key}
                    title={`${g.org_name} · NPI ${g.npi}`}
                    subtitle={`${g.rows.length} records`}
                  >
                    <ul className="divide-y divide-slate-100">
                      {g.rows.map((r) => (
                        <li
                          key={r.provider_id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                        >
                          <span>
                            <strong>{r.full_name}</strong> · {r.claim_count.toLocaleString("en-US")}{" "}
                            claims{r.provider_id === keep.provider_id ? " · suggested to keep" : ""}
                          </span>
                          {r.provider_id !== keep.provider_id && (
                            <Button
                              variant="secondary"
                              className="!py-1"
                              loading={busy}
                              onClick={() => setMerge({ keep, remove: r })}
                            >
                              Merge into “{keep.full_name}”
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>
          )
        }
      </Loadable>
      <Modal
        open={!!merge}
        onClose={() => setMerge(null)}
        title="Merge providers?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setMerge(null)}>
              Cancel
            </Button>
            <Button onClick={run}>Verify & merge</Button>
          </>
        }
      >
        {merge && (
          <>
            <Alert kind="warning">
              All claims, findings and scores for “{merge.remove.full_name}” move to “
              {merge.keep.full_name}”. The duplicate record is deactivated. This can't be undone
              automatically.
            </Alert>
            <p className="mt-3 text-sm">This action is recorded in the audit log.</p>
          </>
        )}
      </Modal>
    </div>
  );
}
