import { Segmented } from "@/components/ui/Tabs";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  KanbanSquare,
  Search,
  Stethoscope,
  Table2,
  X,
} from "lucide-react";
import { IconFlowButton } from "@/components/ui/flow-button";
import { useRef, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { invoke } from "@/lib/api";
import { useAsync, useDebounced } from "@/lib/hooks";
import { LEAD_STATUS_LABEL, date, usd } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Input,
  Loadable,
  PageHeader,
  Select,
  Table,
} from "@/components/ui";
import { TestBadge } from "@/components/ui/TestBadge";
import { pipelineTotal, visibleOrganizations } from "@/lib/admin/pipeline";

type Org = {
  id: string;
  name: string;
  specialty: string | null;
  lead_status: string | null;
  is_client: boolean;
  created_at: string;
  provider_count: number | null;
  headline_usd: number | null;
  last_run_status: string | null;
  coders: string | null;
  sales_reps: string | null;
  utm_campaign: string | null;
  is_test: boolean;
  report_delivered_at?: string | null;
};

export default function Orgs() {
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"table" | "pipeline">("table");
  const [withTest, setWithTest] = useState(false);
  const q = useDebounced(search);
  const orgs = useAsync(
    () => invoke<Org[]>("organizations", { action: "list", search: q || null, status: status || null }),
    [q, status],
  );
  return (
    <div>
      <PageHeader title="Organizations" />
      <Segmented
        role="group"
        label="View"
        className="mb-4"
        active={view}
        onChange={setView}
        tabs={[
          [
            "table",
            <>
              <Table2 size={16} />
              Table
            </>,
          ],
          [
            "pipeline",
            <>
              <KanbanSquare size={16} />
              Lead pipeline
            </>,
          ],
        ]}
      />
      <Card>
        <div className="ui-toolbar mb-4">
          <div className="ui-search">
            <Search size={18} aria-hidden />
            <Input
              aria-label="Search practice name"
              placeholder="Search practice name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="ui-search-clear"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <Select
            aria-label="Filter by status"
            className="ui-status-select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            placeholder="All statuses"
            options={Object.entries(LEAD_STATUS_LABEL) as [string, string][]}
          />
          <Checkbox
            label="Include test practices"
            checked={withTest}
            onChange={(e) => setWithTest(e.target.checked)}
          />
          {orgs.data &&
            (() => {
              const t = pipelineTotal(orgs.data, withTest);
              return (
                <span className="ui-toolbar-summary">
                  {t.leads} leads · {usd(t.total)} total opportunity
                  {withTest ? "" : " (test practices left out)"}
                </span>
              );
            })()}
        </div>
        <Loadable state={orgs}>
          {(rows) =>
            view === "pipeline" ? (
              <Pipeline
                rows={visibleOrganizations(rows, withTest)}
                withTest={withTest}
                q={q}
                onOpen={(id) => nav(`/admin/orgs/${id}`)}
              />
            ) : (
              <div className="overflow-x-auto">
                <Table
                  rows={visibleOrganizations(rows, withTest)}
                  rowKey={(r) => r.id}
                  onRowClick={(r) => nav(`/admin/orgs/${r.id}`)}
                  columns={[
                    {
                      key: "name",
                      header: "Practice",
                      render: (r) => (
                        <>
                          <div className="font-medium">
                            {r.name}
                            <TestBadge show={r.is_test} />
                          </div>
                          <div className="text-xs text-slate-500">
                            {r.specialty ?? "-"} · {r.provider_count ?? "?"} providers
                          </div>
                        </>
                      ),
                    },
                    {
                      key: "lead_status",
                      header: "Status",
                      render: (r) => (
                        <>
                          <Badge tone="brand">
                            {LEAD_STATUS_LABEL[r.lead_status ?? "signed_up"] ??
                              r.lead_status ??
                              "Signed up"}
                          </Badge>
                          {r.is_client && (
                            <span className="ml-1">
                              <Badge tone="green">Client</Badge>
                            </span>
                          )}
                        </>
                      ),
                    },
                    {
                      key: "headline",
                      header: "Headline $",
                      className: "text-right",
                      render: (r) =>
                        r.headline_usd != null ? (
                          <strong className="text-emerald-700">{usd(r.headline_usd)}</strong>
                        ) : (
                          "-"
                        ),
                    },
                    { key: "coders", header: "Coder", render: (r) => r.coders ?? "-" },
                    { key: "sales", header: "Sales rep", render: (r) => r.sales_reps ?? "-" },
                    { key: "campaign", header: "Campaign", render: (r) => r.utm_campaign ?? "-" },
                    {
                      key: "created_at",
                      header: "Signed up",
                      render: (r) => date(r.created_at.slice(0, 10)),
                    },
                  ]}
                />
              </div>
            )
          }
        </Loadable>
      </Card>
    </div>
  );
}

const STAGES: [string, string, string[]][] = [
  ["signed_up", "Signed up", ["signed_up"]],
  ["baa_signed", "BAA signed", ["baa_signed"]],
  ["data_uploaded", "Data uploaded", ["data_uploaded"]],
  ["report_delivered", "Report delivered", ["report_delivered"]],
  ["call_booked", "Call booked", ["call_booked"]],
  ["tier2", "Tier 2", ["tier2_requested", "tier2_delivered"]],
];
const H48 = 48 * 3600 * 1000;
const STAGE_DOT: Record<string, string> = {
  signed_up: "#3B82F6",
  baa_signed: "#8B5CF6",
  data_uploaded: "#F59E0B",
  report_delivered: "#F15A24",
  call_booked: "#16A34A",
  tier2: "#1A1A1A",
};
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return d < 1 ? "today" : `${d}d ago`;
};
function Mark({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? (
    <>{text}</>
  ) : (
    <>
      {text.slice(0, i)}
      <mark className="pipe-mark">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}
/** Kanban of leads by stage. Warns on delivered reports with no call booked after 48 hours (age measured from sign-up). */
function Pipeline({
  rows,
  onOpen,
  q,
  withTest,
}: {
  rows: Org[];
  onOpen: (id: string) => void;
  q: string;
  withTest: boolean;
}) {
  const board = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => board.current?.scrollBy({ left: dir * 316, behavior: "smooth" });
  return (
    <div className="pipe-wrap">
      <div className="pipe-arrows">
        <IconFlowButton label="Scroll left" icon={ChevronLeft} onClick={() => scroll(-1)} />
        <IconFlowButton label="Scroll right" icon={ChevronRight} onClick={() => scroll(1)} />
      </div>
      <div ref={board} className="pipe-board">
        {STAGES.map(([key, label, statuses]) => {
          const items = rows.filter((r) => statuses.includes(r.lead_status ?? "signed_up"));
          const total = pipelineTotal(items, withTest).total;
          return (
            <section key={key} className="pipe-col" aria-label={label}>
              <header className="pipe-col-head">
                <div className="flex items-center gap-2">
                  <i style={{ background: STAGE_DOT[key] }} />
                  <h3>{label}</h3>
                  <span className="pipe-count">{items.length}</span>
                </div>
                {items.length > 0 && total > 0 && <p>{usd(total)}</p>}
              </header>
              <ul className="pipe-list">
                {items.map((r) => {
                  const deliveredAt = r.report_delivered_at
                    ? Date.parse(r.report_delivered_at)
                    : NaN;
                  const stale =
                    key === "report_delivered" &&
                    Number.isFinite(deliveredAt) &&
                    Date.now() - deliveredAt > H48;
                  return (
                    <li key={r.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        className="pipe-card"
                        onClick={() => onOpen(r.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onOpen(r.id);
                          }
                        }}
                      >
                        <strong className="pipe-name" title={r.name}>
                          <Mark text={r.name} q={q} />
                          <TestBadge show={r.is_test} />
                        </strong>
                        <span className="pipe-meta">
                          <Stethoscope size={13} aria-hidden />
                          {r.specialty ?? "-"} · {r.provider_count ?? "?"} providers
                        </span>
                        {r.headline_usd != null ? (
                          <span className="pipe-amount">{usd(r.headline_usd)}</span>
                        ) : null}
                        {stale && (
                          <span className="pipe-warn">
                            <Clock size={14} aria-hidden />
                            Waiting 48h+ for a call
                          </span>
                        )}
                        <span className="pipe-foot">
                          <small>Signed up {ago(r.created_at)}</small>
                          <span className="pipe-open" aria-hidden>
                            <ArrowRight size={15} />
                          </span>
                        </span>
                      </div>
                    </li>
                  );
                })}
                {items.length === 0 && (
                  <li className="pipe-empty">
                    <Inbox size={18} aria-hidden />
                    No leads in this stage
                  </li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
