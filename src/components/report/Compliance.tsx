import type { ReportPayload } from "@/types";
import { Badge, Table } from "@/components/ui";
import { date } from "@/lib/format";
import { NotEnoughData, Section } from "./common";
import { FindingsList } from "./FindingsList";

const RESULT: Record<string, ["green" | "red" | "amber" | "gray", string]> = {
  clear: ["green", "Clear"],
  confirmed_match: ["red", "Excluded - confirmed"],
  under_review: ["amber", "Under review"],
};

export function Compliance({ p }: { p: ReportPayload }) {
  const ex = p.compliance.exclusion,
    en = p.compliance.enrollment;
  return (
    <div>
      <FindingsList title="Compliance findings" findings={p.findings.filter(f => !f.locked && (f.direction === "compliance" || f.direction === "overcode" || ["enrollment", "exclusion"].includes(f.engine)))} />
      <Section
        title="Exclusion screening (OIG LEIE and SAM.gov)"
        subtitle={ex.leie_version ? `List version: ${ex.leie_version}` : undefined}
      >
        {ex.status === "insufficient_data" ? (
          <NotEnoughData message={ex.message} />
        ) : (
          <Table
            rows={ex.people}
            rowKey={(r) => r.name + r.source}
            columns={[
              { key: "name", header: "Person" },
              {
                key: "type",
                header: "Type",
                render: (r) => (r.type === "provider" ? "Provider" : "Staff"),
              },
              { key: "source", header: "List" },
              {
                key: "result",
                header: "Result",
                render: (r) => {
                  const [t, l] = RESULT[r.result] ?? ["gray", r.result];
                  return <Badge tone={t}>{l}</Badge>;
                },
              },
              {
                key: "checked_at",
                header: "Checked",
                render: (r) => date(r.checked_at?.slice(0, 10)),
              },
            ]}
          />
        )}
      </Section>
      <Section title="Enrollment and credentialing (NPPES / PECOS)">
        {en.note && <p className="mb-2 text-sm text-slate-500">{en.note}</p>}
        <Table
          rows={en.providers}
          rowKey={(r) => r.provider}
          columns={[
            { key: "provider", header: "Provider" },
            { key: "npi", header: "NPI" },
            {
              key: "nppes",
              header: "NPPES",
              render: (r) => (
                <Badge
                  tone={
                    r.nppes === "A"
                      ? "green"
                      : r.nppes === "not_checked" || r.nppes === "not_checked_test"
                        ? "gray"
                        : "red"
                  }
                >
                  {r.nppes === "A"
                    ? "Active"
                    : r.nppes === "not_checked_test"
                      ? "Not checked (test)"
                      : r.nppes === "not_checked"
                      ? "Not checked"
                      : r.nppes === "not_found"
                        ? "Not found"
                        : "Inactive"}
                </Badge>
              ),
            },
            { key: "taxonomy", header: "Taxonomy", render: (r) => r.taxonomy ?? "-" },
            {
              key: "pecos",
              header: "Medicare PECOS",
              render: (r) =>
                r.pecos === null || r.pecos === undefined ? "-" : r.pecos ? "Found" : "Not found",
            },
            {
              key: "issues",
              header: "Issues",
              render: (r) =>
                r.issues
                  .filter((i) => i !== "NPPES not checked" && i !== "Not checked (test)")
                  .join("; ") || "None",
            },
          ]}
        />
      </Section>
    </div>
  );
}
