// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: crm-sync                           (PRD 14.1, 15)
// Sends pending crm_sync_log rows (written by a DB trigger on every lead_status
// change) to Zoho CRM as Lead upserts, plus a Note when the report is delivered.
// Business contact data and aggregate audit numbers only - never PHI.
// Retries up to 3 times with backoff (2, 4, 8 minutes). Without Zoho secrets rows
// are marked 'skipped' so the demo still works.
//
// Zoho access: the linked "Zoho CRM" connector (LOVABLE_API_KEY + ZOHO_CRM_API_KEY via the gateway);
//          no Zoho keys in this app. APP_BASE_URL gives sales the portal link.
// Sent to Zoho: practice business contact, status/dates, UTM, top finding titles, portal link.
// Never patient data, claims or dollar amounts.
// Callers: signed-in user (their org; admins: all orgs) or the service role (scheduled job).
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";
import { ZOHO_GATEWAY, zohoConfigured, zohoHeaders } from "./_shared/zoho.server";

const STATUS_LABEL: Record<string, string> = {
  signed_up: "Signed up",
  baa_signed: "BAA signed",
  data_uploaded: "Data uploaded",
  report_delivered: "Report delivered",
  call_booked: "Call booked",
  tier2_requested: "Tier 2 requested",
  tier2_delivered: "Tier 2 delivered",
};

type Payload = {
  org_id: string;
  crm_lead_id: string | null;
  lead_status: string;
  contact: { full_name: string | null; email: string | null; phone: string | null };
  practice: {
    name: string;
    specialty: string | null;
    provider_count: number | null;
    pm_system: string | null;
  };
  utm: Record<string, string>;
  consent: { contact: boolean; text: string | null; at: string | null; ip: string | null };
  baa_signed_at: string | null;
  call_booked_at: string | null;
  audit: null | {
    run_id: string;
    headline_usd: number;
    max_denial_rate_pct: number | null;
    days_in_ar: number | null;
    top_findings: string[];
    report_path: string;
  };
  tier2: null | {
    run_id: string;
    status: string;
    accuracy_pct: number | null;
    undercode_annual_usd: number | null;
    overcode_projected_usd: number | null;
  };
};

/** Map our payload to Zoho Lead fields (standard fields + Description). */
export function toZohoLead(p: Payload, event: string, baseUrl: string) {
  const name = (p.contact.full_name ?? "").trim().split(/\s+/);
  const last = name.length > 1 ? name.pop()! : name[0] || p.practice.name;
  const lines = [
    `Event: ${STATUS_LABEL[event] ?? event}`,
    `Specialty: ${p.practice.specialty ?? "-"}, providers: ${p.practice.provider_count ?? "-"}, PM system: ${p.practice.pm_system ?? "-"}`,
    `Contact consent: ${p.consent.contact ? "yes" : "no"}${p.consent.at ? ` (${p.consent.at})` : ""}`,
    `UTM: ${
      ["utm_source", "utm_medium", "utm_campaign", "utm_content"]
        .map((k) => p.utm?.[k])
        .filter(Boolean)
        .join(" / ") || "-"
    }`,
  ];
  if (p.baa_signed_at) lines.push(`BAA signed: ${p.baa_signed_at}`);
  if (p.call_booked_at) lines.push(`Call booked: ${p.call_booked_at}`);
  if (p.audit) {
    if (p.audit.max_denial_rate_pct != null)
      lines.push(`Highest payer denial rate: ${p.audit.max_denial_rate_pct}%`);
    if (p.audit.days_in_ar != null) lines.push(`Days in A/R: ${p.audit.days_in_ar}`);
    if (p.audit.top_findings?.length)
      lines.push(`Top findings: ${p.audit.top_findings.join("; ")}`);
    lines.push(`Report: ${baseUrl}${p.audit.report_path}`);
  }
  if (p.tier2) {
    lines.push(
      `Tier 2: ${p.tier2.status}${p.tier2.accuracy_pct != null ? `, accuracy ${p.tier2.accuracy_pct}%` : ""}`,
    );
  }
  return {
    Last_Name: last,
    First_Name: name.join(" ") || undefined,
    Company: p.practice.name,
    Email: p.contact.email ?? undefined,
    Phone: p.contact.phone ?? undefined,
    Lead_Status: STATUS_LABEL[event] ?? event,
    Lead_Source: p.utm?.utm_source ? `Ad - ${p.utm.utm_source}` : "Website",
    Description: lines.join("\n"),
  };
}

export async function processPending(db: SupabaseClient, orgId: string | null) {
  let q = db
    .from("crm_sync_log")
    .select("id,org_id,event,request_summary,attempts,status,last_attempt_at")
    .in("status", ["pending", "failed"])
    .lt("attempts", 3)
    .order("id")
    .limit(25);
  if (orgId) q = q.eq("org_id", orgId);
  const { data: rows, error } = await q;
  if (error) throw new Error(error.message);
  const configured = zohoConfigured();
  const baseUrl = Deno.env.get("APP_BASE_URL") || "";
  const out = { sent: 0, skipped: 0, failed: 0, waiting: 0 };

  const staging = !isProductionEnv(serverAppEnv());
  const orgIds = [...new Set((rows ?? []).map((r) => r.org_id))];
  const { data: testOrgs } = orgIds.length
    ? await db.from("organizations").select("id").in("id", orgIds).eq("is_test", true)
    : { data: [] };
  const isTest = new Set((testOrgs ?? []).map((o: { id: string }) => o.id));
  for (const row of rows ?? []) {
    if (isTest.has(row.org_id)) {
      // test practices are never sent to Zoho
      await db
        .from("crm_sync_log")
        .update({ status: "skipped", note: "Test practice: never sent to Zoho" })
        .eq("id", row.id);
      out.skipped++;
      continue;
    }
    if (staging) {
      await db
        .from("crm_sync_log")
        .update({ status: "skipped", note: "Non-production environment: CRM sync disabled" })
        .eq("id", row.id);
      out.skipped++;
      continue;
    }
    if (!configured) {
      await db
        .from("crm_sync_log")
        .update({ status: "skipped", note: "Zoho CRM connector not linked" })
        .eq("id", row.id);
      out.skipped++;
      continue;
    }
    if (
      row.status === "failed" &&
      row.last_attempt_at &&
      Date.now() - Date.parse(row.last_attempt_at) < 2 ** row.attempts * 60_000
    ) {
      out.waiting++;
      continue;
    } // backoff
    try {
      const { data: fresh } = await db.rpc("build_crm_payload", { p_org: row.org_id }); // numbers as of now
      const payload = (fresh ?? row.request_summary) as Payload;
      const headers = zohoHeaders();
      const res = await fetch(`${ZOHO_GATEWAY}/Leads/upsert`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          data: [toZohoLead(payload, row.event, baseUrl)],
          duplicate_check_fields: ["Email"],
        }),
      });
      const body = await res.json().catch(() => ({}));
      const leadId = body?.data?.[0]?.details?.id;
      if (!res.ok || body?.data?.[0]?.status !== "success")
        throw new Error(`Zoho ${res.status} ${body?.data?.[0]?.code ?? ""}`);
      if (leadId && row.event === "report_delivered" && payload.audit) {
        await fetch(`${ZOHO_GATEWAY}/Leads/${leadId}/Notes`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            data: [
              {
                Note_Title: "Free audit report delivered",
                Note_Content: `Top findings: ${payload.audit.top_findings.join("; ")}. Report: ${baseUrl}${payload.audit.report_path}`,
              },
            ],
          }),
        }).catch(() => null);
      }
      await db
        .from("crm_sync_log")
        .update({
          status: "sent",
          response_code: res.status,
          attempts: row.attempts + 1,
          sent_at: new Date().toISOString(),
          last_attempt_at: new Date().toISOString(),
          note: null,
        })
        .eq("id", row.id);
      if (leadId)
        await db.from("organizations").update({ crm_lead_id: leadId }).eq("id", row.org_id);
      out.sent++;
    } catch (e) {
      await db
        .from("crm_sync_log")
        .update({
          status: "failed",
          attempts: row.attempts + 1,
          last_attempt_at: new Date().toISOString(),
          note: e instanceof Error ? e.message : "error",
        })
        .eq("id", row.id);
      out.failed++;
    }
  }
  return { ...out, zoho_configured: configured };
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  let orgId: string | null = null;
  if (token !== serviceKey) {
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: u } = await userDb.auth.getUser(token);
    if (!u?.user) return json({ error: "Not signed in" }, 401);
    const { data: prof } = await userDb
      .from("profiles")
      .select("org_id,role")
      .eq("id", u.user.id)
      .single();
    if (!prof) return json({ error: "No profile" }, 403);
    const { data: isAdmin } = await userDb.rpc("is_admin");
    orgId = isAdmin ? null : prof.org_id;
  }
  try {
    return json(await processPending(db, orgId));
  } catch (e) {
    console.error("CRM_SYNC_FAILED");
    return json({ error: "CRM sync failed" }, 500);
  }
}

if (!Deno.env.get("CRM_TEST")) Deno.serve(handler);
