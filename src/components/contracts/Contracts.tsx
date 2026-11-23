import { useRef, useState } from "react";
import { Download, FileUp, Plus, ShieldCheck } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  Field,
  Input,
  Loadable,
  Modal,
  Select,
  Stat,
  Tabs,
} from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/hooks";
import { invoke, rpc, errorText } from "@/lib/api";
import { usdCents } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { downloadCsv } from "@/lib/csv";
import type { Contract, ContractDashboard, ContractInput, HealthRow } from "@/lib/contracts/schema";
export function Contracts({ orgId }: { orgId: string }) {
  const { ctx } = useAuth();
  const d = useAsync(() => rpc<ContractDashboard>("contract_dashboard", { p_org: orgId }), [orgId]);
  const health = useAsync(() => rpc<HealthRow[]>("contract_health", { p_org: orgId }), [orgId]);
  const [tab, setTab] = useState("contracts"),
    [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [benchmark, setBenchmark] = useState("");
  const [copy, setCopy] = useState<Contract | null>(null);
  const manage = ["practice_owner", "admin", "coder"].includes(ctx?.role ?? "");
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      await Promise.all([d.reload(true), health.reload(true)]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      {error && <Alert kind="error">{error}</Alert>}
      <Tabs
        tabs={[
          ["contracts", "Contracts"],
          ["variance", "Contractual variance"],
          ["health", "Contract health"],
        ]}
        active={tab}
        onChange={setTab}
      />
      <Loadable state={d}>
        {(data) => (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Stat
                label="Contractual variance"
                value={usdCents(data.total_variance)}
                hint="Expected allowance minus allowed · audit period"
              />
              <Stat
                label="Contract versions"
                value={String(data.contracts.length)}
                hint={`${data.contracts.filter((c) => c.active).length} active`}
              />
              <Stat
                label="Missing calculation evidence"
                value={String(data.unavailable_lines)}
                hint="Not evaluated; never counted as zero"
              />
            </div>
            {tab === "contracts" && (
              <>
                <div className="flex justify-end">
                  {manage && (
                    <Button onClick={() => setEdit(true)}>
                      <Plus className="h-4 w-4" />
                      New contract version
                    </Button>
                  )}
                </div>
                {data.contracts.length === 0 ? (
                  <p className="py-6 text-muted-foreground">
                    No new contracts. Existing fee-schedule underpayment checks remain unchanged.
                  </p>
                ) : (
                  data.contracts.map((c) => (
                    <article key={c.id} className="border-b border-border py-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-semibold">
                            {c.source} · Version {c.version}
                          </h2>
                          <p className="text-sm">
                            {c.effective_from} – {c.effective_to || "Open ended"} ·{" "}
                            {c.basis === "medicare"
                              ? `${c.multiplier * 100}% Medicare`
                              : `${c.rates.length} schedule rates`}{" "}
                            · Locality {c.locality}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge tone={c.active ? "green" : "gray"}>
                            {c.active ? "Active" : "Draft"}
                          </Badge>
                          {manage && !c.active && (
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() =>
                                run(async () => {
                                  await rpc("contract_activate", { p_id: c.id });
                                })
                              }
                            >
                              <ShieldCheck className="h-4 w-4" />
                              Activate
                            </Button>
                          )}
                          {manage && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() => {
                                setEdit(true);
                                setCopy(c);
                              }}
                            >
                              New version from this
                            </Button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </>
            )}
            {tab === "variance" && (
              <>
                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    disabled={busy || !data.lines.some((l) => l.flagged)}
                    hint={busy ? undefined : "No flagged lines to export"}
                    onClick={() =>
                      run(async () => {
                        const r = await invoke<{ rows: Record<string, unknown>[] }>("contracts", {
                          action: "export",
                          org_id: orgId,
                        });
                        downloadCsv("revcontrol-payer-contract-variance.csv", r.rows);
                      })
                    }
                  >
                    <Download className="h-4 w-4" />
                    Payer representative export
                  </Button>
                </div>
                {!data.run_id && (
                  <Alert kind="info">
                    No available audit calculation snapshot. Practice figures appear after report
                    publication.
                  </Alert>
                )}
                <div className="space-y-3">
                  {data.by_month.some((m) => m.lines > 0) ? (
                    data.by_month
                      .filter((m) => m.lines > 0)
                      .map((m) => (
                        <div
                          className="flex flex-wrap justify-between gap-2 border-b border-border py-3"
                          key={`${m.month}:${m.payer}:${m.cpt}`}
                        >
                          <span>
                            {m.month} · {m.payer} · {m.cpt} · {m.lines} lines
                          </span>
                          <strong>{usdCents(m.variance)}</strong>
                        </div>
                      ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No monthly contractual variance rows for the available audit.
                    </p>
                  )}
                </div>
                <h2 className="font-semibold">Lines to review for appeal</h2>
                {data.lines.some((l) => l.flagged) ? (
                  data.lines
                    .filter((l) => l.flagged)
                    .map((l, i) => (
                      <article className="rounded-lg border border-border bg-card p-4" key={i}>
                        <div className="flex flex-wrap justify-between gap-2">
                          <strong>
                            {l.claim_ref} · {l.payer} · {l.cpt}
                          </strong>
                          <strong>{usdCents(l.variance)} variance</strong>
                        </div>
                        <p className="text-sm">
                          {l.dos} · Expected {usdCents(l.expected)} · Allowed {usdCents(l.allowed)}
                        </p>
                        <details className="mt-2 text-sm">
                          <summary>Expected allowance because…</summary>
                          {l.trace.steps.map((s, j) => (
                            <p key={j}>
                              {s.step}
                              {s.amount !== undefined ? ` ${usdCents(s.amount)}` : ""}
                              {s.factor !== undefined ? ` × ${s.factor}` : ""}
                              {s.rank !== undefined ? ` · rank ${s.rank}` : ""}
                            </p>
                          ))}
                        </details>
                      </article>
                    ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No flagged contractual variance lines to review for appeal.
                  </p>
                )}
              </>
            )}
            {tab === "health" && (
              <>
                <h2 className="font-semibold">Payers allowing below contract</h2>
                {data.lines.some((l) => l.flagged) ? (
                  data.by_month
                    .filter((m) => m.lines > 0)
                    .map((m, i) => (
                      <p key={i}>
                        {m.payer} · {m.cpt} · {usdCents(m.variance)} below contract
                      </p>
                    ))
                ) : (
                  <p className="text-muted-foreground">
                    No flagged contractual variance in the available audit.
                  </p>
                )}
                <div className="border-t border-border pt-4">
                  <h2 className="font-semibold">Contract versus Medicare benchmark</h2>
                  <p className="text-sm text-muted-foreground">
                    Commercial {data.benchmark}% · Medicare Advantage 100% · Medicaid excluded
                  </p>
                  {ctx?.role === "admin" && (
                    <div className="my-3 flex flex-wrap items-end gap-3">
                      <Field label="Commercial benchmark (%)">
                        <Input
                          type="number"
                          value={benchmark || String(data.benchmark)}
                          onChange={(e) => setBenchmark(e.target.value)}
                        />
                      </Field>
                      <Button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await rpc("contract_set_benchmark", {
                              p_org: orgId,
                              p_pct: Number(benchmark || data.benchmark),
                            });
                          })
                        }
                      >
                        Save practice benchmark
                      </Button>
                    </div>
                  )}
                  <Loadable state={health}>
                    {(rows) => (
                      <div className="space-y-2">
                        {rows.length === 0 && (
                          <p className="text-sm text-muted-foreground">
                            No active contract rates available to compare against Medicare yet.
                          </p>
                        )}
                        {rows.slice(0, 300).map((r, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3"
                          >
                            <span>
                              {r.payer} · {r.cpt} · {r.setting} ·{" "}
                              {r.medicare_pct === null
                                ? "Rate unavailable"
                                : `${Number(r.medicare_pct).toFixed(1)}% Medicare`}
                            </span>
                            <Badge
                              tone={
                                r.status === "Below Medicare"
                                  ? "red"
                                  : r.status === "Below benchmark"
                                    ? "amber"
                                    : "gray"
                              }
                            >
                              {r.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </Loadable>
                </div>
              </>
            )}
          </>
        )}
      </Loadable>
      {edit && (
        <ContractEditor
          orgId={orgId}
          initial={copy}
          busy={busy}
          close={() => {
            setEdit(false);
            setCopy(null);
          }}
          save={(payload) =>
            run(async () => {
              await invoke("contracts", { action: "save", org_id: orgId, payload });
              setEdit(false);
              setCopy(null);
            })
          }
        />
      )}
    </div>
  );
}
function ContractEditor({
  orgId,
  initial,
  busy,
  close,
  save,
}: {
  orgId: string;
  initial: Contract | null;
  busy: boolean;
  close: () => void;
  save: (p: ContractInput) => void;
}) {
  const payers = useAsync(async () => {
    const r = await supabase.from("payers").select("id,name").eq("org_id", orgId);
    if (r.error) throw new Error("Payers unavailable");
    return r.data;
  }, [orgId]);
  const [p, setP] = useState<ContractInput>(
    initial ?? {
      payer_id: "",
      effective_from: "",
      effective_to: "",
      basis: "schedule",
      multiplier: 1,
      locality: "",
      plan_type: "commercial",
      source: "",
      rates: [],
      terms: { modifiers: [], reductions: [], carve_outs: [] },
    },
  );
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const change = <K extends keyof ContractInput>(k: K, v: ContractInput[K]) =>
    setP((prev) => ({ ...prev, [k]: v }));
  return (
    <Modal open wide title="New payer contract version" onClose={close}>
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        {err && <Alert kind="error">{err}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Payer">
            <Select
              required
              value={p.payer_id}
              placeholder="Choose payer"
              options={(payers.data ?? []).map((x) => [x.id, x.name])}
              onChange={(e) => change("payer_id", e.target.value)}
            />
          </Field>
          <Field label="Plan type">
            <Select
              value={p.plan_type}
              options={[
                ["commercial", "Commercial"],
                ["medicare_advantage", "Medicare Advantage"],
                ["medicare", "Medicare"],
                ["medicaid", "Medicaid"],
              ]}
              onChange={(e) => change("plan_type", e.target.value as ContractInput["plan_type"])}
            />
          </Field>
          <Field label="Effective from">
            <Input
              required
              type="date"
              value={p.effective_from}
              onChange={(e) => change("effective_from", e.target.value)}
            />
          </Field>
          <Field label="Effective through">
            <Input
              type="date"
              value={p.effective_to ?? ""}
              onChange={(e) => change("effective_to", e.target.value)}
            />
          </Field>
          <Field label="Basis">
            <Select
              value={p.basis}
              options={[
                ["schedule", "Uploaded fee schedule"],
                ["medicare", "Percent of Medicare"],
              ]}
              onChange={(e) => change("basis", e.target.value as ContractInput["basis"])}
            />
          </Field>
          <Field label="Medicare percentage">
            <Input
              required
              type="number"
              min="1"
              step="0.01"
              value={p.multiplier * 100}
              onChange={(e) => change("multiplier", Number(e.target.value) / 100)}
            />
          </Field>
          <Field label="CMS locality">
            <Input
              required
              value={p.locality}
              onChange={(e) => change("locality", e.target.value)}
            />
          </Field>
          <Field label="Contract source / reference">
            <Input
              required
              minLength={5}
              value={p.source}
              onChange={(e) => change("source", e.target.value)}
            />
          </Field>
        </div>
        {p.basis === "schedule" && (
          <div>
            <Button type="button" variant="secondary" onClick={() => file.current?.click()}>
              <FileUp className="h-4 w-4" />
              Upload fee-schedule CSV
            </Button>
            <input
              ref={file}
              className="hidden"
              type="file"
              accept=".csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const r = await invoke<{ rates: ContractInput["rates"] }>("contracts", {
                    action: "parse",
                    org_id: orgId,
                    csv: await f.text(),
                  });
                  change("rates", r.rates);
                  setErr("");
                } catch (e) {
                  setErr(errorText(e));
                }
              }}
            />
            <p className="mt-2 text-sm">
              {p.rates.length} rates · CPT, Rate, optional Modifier and Setting
            </p>
          </div>
        )}
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Modifier adjustments</h3>
            <Button
              type="button"
              variant="ghost"
              aria-label="Add modifier"
              onClick={() =>
                change("terms", {
                  ...p.terms,
                  modifiers: [
                    ...p.terms.modifiers,
                    { modifier: "", factor: 1, order: p.terms.modifiers.length },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {p.terms.modifiers.map((m, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-3">
              <Field label="Modifier">
                <Input
                  value={m.modifier}
                  maxLength={2}
                  onChange={(e) =>
                    change("terms", {
                      ...p.terms,
                      modifiers: p.terms.modifiers.map((x, j) =>
                        j === i ? { ...x, modifier: e.target.value.toUpperCase() } : x,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Payment percentage">
                <Input
                  type="number"
                  value={m.factor * 100}
                  onChange={(e) =>
                    change("terms", {
                      ...p.terms,
                      modifiers: p.terms.modifiers.map((x, j) =>
                        j === i ? { ...x, factor: Number(e.target.value) / 100 } : x,
                      ),
                    })
                  }
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  change("terms", {
                    ...p.terms,
                    modifiers: p.terms.modifiers.filter((_, j) => j !== i),
                  })
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </section>
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Multiple-procedure groups</h3>
            <Button
              type="button"
              variant="ghost"
              aria-label="Add reduction group"
              onClick={() =>
                change("terms", {
                  ...p.terms,
                  reductions: [
                    ...p.terms.reductions,
                    {
                      group: `Group ${p.terms.reductions.length + 1}`,
                      codes: [],
                      use_mpi2: false,
                      factors: [1, 0.5],
                      exempt_modifiers: [],
                    },
                  ],
                })
              }
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {p.terms.reductions.map((r, i) => {
            const update = (patch: Partial<typeof r>) =>
              change("terms", {
                ...p.terms,
                reductions: p.terms.reductions.map((x, j) => (j === i ? { ...x, ...patch } : x)),
              });
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-2">
                <Field label="Group">
                  <Input value={r.group} onChange={(e) => update({ group: e.target.value })} />
                </Field>
                <Field label="Eligible CPTs">
                  <Input
                    value={r.codes.join(" ")}
                    onChange={(e) =>
                      update({ codes: e.target.value.toUpperCase().split(/[ ,]+/).filter(Boolean) })
                    }
                  />
                </Field>
                <Field label="Rank percentages (primary, secondary…) ">
                  <Input
                    value={r.factors.map((f) => f * 100).join(" ")}
                    onChange={(e) =>
                      update({
                        factors: e.target.value
                          .split(/[ ,]+/)
                          .filter(Boolean)
                          .map(Number)
                          .map((v) => v / 100),
                      })
                    }
                  />
                </Field>
                <Field label="Exempt modifiers">
                  <Input
                    value={r.exempt_modifiers.join(" ")}
                    onChange={(e) =>
                      update({
                        exempt_modifiers: e.target.value
                          .toUpperCase()
                          .split(/[ ,]+/)
                          .filter(Boolean),
                      })
                    }
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={r.use_mpi2}
                    onChange={(e) => update({ use_mpi2: e.target.checked })}
                  />
                  Include CMS MPI-2 codes
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    change("terms", {
                      ...p.terms,
                      reductions: p.terms.reductions.filter((_, j) => j !== i),
                    })
                  }
                >
                  Remove group
                </Button>
              </div>
            );
          })}
        </section>
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex justify-between">
            <h3 className="font-semibold">Carve-outs</h3>
            <Button
              type="button"
              variant="ghost"
              aria-label="Add carve-out"
              onClick={() =>
                change("terms", {
                  ...p.terms,
                  carve_outs: [...p.terms.carve_outs, { cpt: "", rate: 0, exempt_reduction: true }],
                })
              }
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {p.terms.carve_outs.map((r, i) => (
            <div key={i} className="grid gap-3 sm:grid-cols-3">
              <Field label="CPT">
                <Input
                  value={r.cpt}
                  onChange={(e) =>
                    change("terms", {
                      ...p.terms,
                      carve_outs: p.terms.carve_outs.map((x, j) =>
                        j === i ? { ...x, cpt: e.target.value.toUpperCase() } : x,
                      ),
                    })
                  }
                />
              </Field>
              <Field label="Fixed rate">
                <Input
                  type="number"
                  value={r.rate}
                  onChange={(e) =>
                    change("terms", {
                      ...p.terms,
                      carve_outs: p.terms.carve_outs.map((x, j) =>
                        j === i ? { ...x, rate: Number(e.target.value) } : x,
                      ),
                    })
                  }
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={r.exempt_reduction}
                  onChange={(e) =>
                    change("terms", {
                      ...p.terms,
                      carve_outs: p.terms.carve_outs.map((x, j) =>
                        j === i ? { ...x, exempt_reduction: e.target.checked } : x,
                      ),
                    })
                  }
                />
                Exempt reduction
              </label>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  change("terms", {
                    ...p.terms,
                    carve_outs: p.terms.carve_outs.filter((_, j) => j !== i),
                  })
                }
              >
                Remove carve-out
              </Button>
            </div>
          ))}
        </section>
        <p className="text-sm text-muted-foreground">
          Rank by modifier-adjusted allowance × units, then line number. Locality rates already
          include GPCI.
        </p>
        <Button type="submit" disabled={busy}>
          Save draft contract
        </Button>
      </form>
    </Modal>
  );
}
