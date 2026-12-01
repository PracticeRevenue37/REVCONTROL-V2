import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { STANDARD_PAYER_NAMES, suggestPayer } from "@/lib/data-quality";
import { PAYER_TYPE_LABEL, num, usd } from "@/lib/format";
import { Badge, Button, Card, Loadable, Select, Table } from "@/components/ui";

export const PAYER_TYPE_OPTIONS: [string, string][] = Object.entries(PAYER_TYPE_LABEL);

export const canEditDetectedPayers = (role: string | null | undefined): boolean =>
  role === "practice_owner" || role === "admin";

export type DetectedPayerRow = {
  id: string;
  name: string;
  payer_id_edi: string | null;
  financial_class: string | null;
  payer_type: string | null;
  standard_name: string | null;
  standard_confirmed: boolean;
  claims_count: number;
  total_charges: number;
  total_paid: number;
};

async function loadDetectedPayersFallback(orgId: string): Promise<DetectedPayerRow[]> {
  type FallbackPayer = {
    id: string;
    name: string;
    payer_id_edi?: string | null;
    financial_class?: string | null;
    payer_type?: string | null;
    standard_name?: string | null;
    standard_confirmed?: boolean | null;
  };
  const loadPayers = async (withFc: boolean) =>
    (await supabase
      .from("payers")
      .select(
        withFc
          ? "id,name,payer_id_edi,financial_class,payer_type,standard_name,standard_confirmed"
          : "id,name,payer_id_edi,payer_type,standard_name,standard_confirmed",
      )
      .eq("org_id", orgId)
      .order("name")) as unknown as {
      data: FallbackPayer[] | null;
      error: { code?: string; message: string } | null;
    };
  let payerRes = await loadPayers(true);
  if (payerRes.error?.code === "42703") {
    payerRes = await loadPayers(false);
  }
  if (payerRes.error) throw payerRes.error;
  const payers = payerRes.data ?? [];
  if (!payers.length) return [];

  const [claimsRes, remitsRes] = await Promise.all([
    supabase.from("claims").select("payer_id,total_charge,total_paid").eq("org_id", orgId),
    supabase.from("remits").select("payer_id,paid").eq("org_id", orgId),
  ]);
  const claimsByPayer = new Map<string, { claims: number; charges: number; paid: number }>();
  for (const c of (claimsRes.data ?? []) as {
    payer_id: string | null;
    total_charge: number | null;
    total_paid: number | null;
  }[]) {
    if (!c.payer_id) continue;
    const agg = claimsByPayer.get(c.payer_id) ?? { claims: 0, charges: 0, paid: 0 };
    agg.claims += 1;
    agg.charges += Number(c.total_charge ?? 0);
    agg.paid += Number(c.total_paid ?? 0);
    claimsByPayer.set(c.payer_id, agg);
  }
  const remitPaidByPayer = new Map<string, number>();
  for (const r of (remitsRes.data ?? []) as { payer_id: string | null; paid: number | null }[]) {
    if (!r.payer_id) continue;
    remitPaidByPayer.set(r.payer_id, (remitPaidByPayer.get(r.payer_id) ?? 0) + Number(r.paid ?? 0));
  }

  return payers
    .map((p) => {
      const agg = claimsByPayer.get(p.id) ?? { claims: 0, charges: 0, paid: 0 };
      const remitPaid = remitPaidByPayer.get(p.id);
      return {
        id: p.id,
        name: p.name,
        payer_id_edi: p.payer_id_edi ?? null,
        financial_class: p.financial_class ?? null,
        payer_type: p.payer_type ?? null,
        standard_name: p.standard_name ?? null,
        standard_confirmed: !!p.standard_confirmed,
        claims_count: agg.claims,
        total_charges: Math.round(agg.charges * 100) / 100,
        total_paid: Math.round((remitPaid ?? agg.paid) * 100) / 100,
      };
    })
    .sort((a, b) => Number(a.standard_confirmed) - Number(b.standard_confirmed) || b.total_charges - a.total_charges || a.name.localeCompare(b.name));
}

export function DetectedPayersCard({
  embedded = false,
  onChange,
}: {
  embedded?: boolean;
  onChange?: () => void;
}) {
  const { ctx } = useAuth();
  const orgId = ctx?.org_id;
  const canEdit = canEditDetectedPayers(ctx?.role);
  const state = useAsync(async () => {
    if (!orgId) return [] as DetectedPayerRow[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const res = await (supabase.rpc as any)("detected_payers_summary", { p_org: orgId });
    if (res.error) {
      if (res.error.code === "PGRST202" || /could not find the function/i.test(res.error.message ?? "")) {
        return loadDetectedPayersFallback(orgId);
      }
      throw res.error;
    }
    return (res.data ?? []) as DetectedPayerRow[];
  }, [orgId]);

  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [busyTypeId, setBusyTypeId] = useState<string | null>(null);

  const confirm = async (row: DetectedPayerRow, standardName: string) => {
    if (!standardName) return;
    setBusyId(row.id);
    const { error } = await supabase.rpc(
      "confirm_payer_mapping" as never,
      { p_payer: row.id, p_standard: standardName } as never,
    );
    setBusyId(null);
    if (error) return toast.error("Could not confirm this payer. Please try again.");
    toast.success(`${row.name} confirmed as ${standardName}.`);
    state.reload(true);
    onChange?.();
  };

  const updatePayerType = async (row: DetectedPayerRow, nextType: string) => {
    if (!nextType || nextType === (row.payer_type ?? "other")) return;
    setBusyTypeId(row.id);
    const { error } = await supabase.rpc(
      "set_payer_type" as never,
      { p_payer: row.id, p_payer_type: nextType } as never,
    );
    setBusyTypeId(null);
    if (error) {
      const missing =
        error.code === "PGRST202" || /could not find the function/i.test(error.message ?? "");
      return toast.error(
        missing
          ? "Payer type editing requires the latest database update."
          : "Could not update payer type. Please try again.",
      );
    }
    toast.success(`${row.name} set to ${PAYER_TYPE_LABEL[nextType] ?? nextType}.`);
    state.reload(true);
    onChange?.();
  };

  const body = (
    <Loadable state={state}>
      {(rows) => {
        if (!rows.length) {
          return (
            <p className="text-sm text-muted-foreground">
              No payers detected yet. Payers are added automatically when you upload 837P, 835, or spreadsheet files.
            </p>
          );
        }
        const pendingCount = rows.filter((r) => !r.standard_confirmed).length;
        return (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {pendingCount > 0
                ? `${rows.length} detected from uploaded files · ${pendingCount} need confirmation.`
                : `${rows.length} detected from uploaded files · all matched and confirmed.`}
            </p>
            <Table
              rows={rows}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "name",
                  header: "Payer",
                  render: (r) => (
                    <div>
                      <div className="font-medium">{r.name}</div>
                      {r.standard_name && r.standard_name !== r.name && (
                        <div className="text-xs text-muted-foreground">Matched: {r.standard_name}</div>
                      )}
                    </div>
                  ),
                },
                {
                  key: "payer_id_edi",
                  header: "Payer ID",
                  className: "whitespace-nowrap",
                  render: (r) => r.payer_id_edi || "—",
                },
                {
                  key: "financial_class",
                  header: "Financial class",
                  className: "whitespace-nowrap",
                  render: (r) =>
                    r.financial_class || PAYER_TYPE_LABEL[r.payer_type ?? "other"] || "Other",
                },
                {
                  key: "payer_type",
                  header: "Payer type",
                  className: "whitespace-nowrap",
                  render: (r) => {
                    const curType = r.payer_type || "other";
                    if (!canEdit) return PAYER_TYPE_LABEL[curType] || "Other / unknown";
                    return (
                      <div className="w-44">
                        <Select
                          aria-label={`Payer type for ${r.name}`}
                          value={curType}
                          disabled={busyTypeId === r.id}
                          onChange={(e) => updatePayerType(r, e.target.value)}
                          options={PAYER_TYPE_OPTIONS}
                        />
                      </div>
                    );
                  },
                },
                {
                  key: "claims_count",
                  header: "Claims",
                  className: "text-right whitespace-nowrap",
                  render: (r) => num(r.claims_count),
                },
                {
                  key: "total_charges",
                  header: "Charges",
                  className: "text-right whitespace-nowrap",
                  render: (r) => usd(r.total_charges),
                },
                {
                  key: "total_paid",
                  header: "Paid",
                  className: "text-right whitespace-nowrap",
                  render: (r) => usd(r.total_paid),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (r) => {
                    if (r.standard_confirmed) return <Badge tone="green">Confirmed</Badge>;
                    const val = choice[r.id] ?? suggestPayer(r.name) ?? "";
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="amber">Please confirm</Badge>
                        {canEdit && (
                          <>
                            <div className="w-52">
                              <Select
                                aria-label={`Standard payer for ${r.name}`}
                                value={val}
                                onChange={(e) => setChoice({ ...choice, [r.id]: e.target.value })}
                                options={STANDARD_PAYER_NAMES}
                                placeholder="Choose payer"
                              />
                            </div>
                            <Button
                              variant="secondary"
                              className="!px-2 !py-1 text-xs"
                              disabled={!val || busyId === r.id}
                              onClick={() => confirm(r, val)}
                            >
                              Confirm
                            </Button>
                          </>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </div>
        );
      }}
    </Loadable>
  );

  if (embedded) return body;
  return (
    <Card
      title="Detected payers"
      subtitle="Detected automatically from your uploaded 837P, 835, and spreadsheet files — no manual entry needed."
    >
      {body}
    </Card>
  );
}