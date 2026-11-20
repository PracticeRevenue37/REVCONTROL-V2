import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { useAsync } from "@/lib/hooks";
import { invoke } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  COMPLETE_EXTRAS,
  ESSENTIALS_EXTRAS,
  FREE_FEATURES,
  PLAN_LABEL,
  type Plan,
} from "@/lib/plans";
import { Alert, Button, LinkButton } from "@/components/ui";

const CARDS: [Plan, string, string[]][] = [
  ["free", "One audit per 12 months", FREE_FEATURES],
  ["essentials", "Everything in Free Audit, plus", ESSENTIALS_EXTRAS],
  ["complete", "Everything in Essentials, plus", COMPLETE_EXTRAS],
];
const PLANS: Plan[] = ["free", "essentials", "complete"];

type Settings = { plan: Plan; price_label: string; limits: Record<string, number | null> };
type Feature = { feature_key: string; label: string; in_essentials: boolean; in_complete: boolean };

// Fixed rows; features and limits below them come from the admin plan settings.
const BASE_ROWS: [string, [boolean, boolean, boolean]][] = [
  ["Tier 1 revenue audit", [true, true, true]],
  ["Revenue opportunity, area totals, data quality score", [true, true, true]],
  ["Top 3 findings in full", [true, true, true]],
  ["Compliance risks in full", [true, true, true]],
  ["Every finding in full", [false, true, true]],
];
const LIMIT_ROWS: [string, string, string][] = [
  ["users", "Users", ""],
  ["appeal_letters_month", "Appeal letters", " / month"],
  ["scrub_claims_month", "Scrubber claims", " / month"],
  ["tier2_charts_quarter", "Tier 2 charts", " / quarter"],
  ["chat_per_day", "Audit Guide messages", " / day"],
];
/** Absent key = not included; null = unlimited (same rule as the server). */
export const limitText = (
  limits: Record<string, number | null> | undefined,
  key: string,
  unit: string,
) =>
  !limits || !(key in limits) || limits[key] === 0
    ? "—"
    : limits[key] === null
      ? "Unlimited"
      : `${limits[key]}${unit}`;

export default function Pricing() {
  const { ctx } = useAuth();
  const data = useAsync(async () => {
    const [s, f] = await Promise.all([
      supabase.from("plan_settings").select("plan,price_label,limits"),
      supabase
        .from("plan_features")
        .select("feature_key,label,in_essentials,in_complete")
        .order("feature_key"),
    ]);
    return {
      settings: Object.fromEntries(
        ((s.data ?? []) as Settings[]).map((r) => [r.plan, r]),
      ) as Partial<Record<Plan, Settings>>,
      features: (f.data ?? []) as Feature[],
    };
  }, []);
  const practice = ["practice_owner", "practice_member"].includes(ctx?.role ?? "");
  const [sent, setSent] = useState<Plan | "error" | null>(null);
  const talk = async (plan: Plan) => {
    if (!practice) {
      window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`REVCONTROL ${PLAN_LABEL[plan]} plan`)}`;
      return;
    }
    try {
      await invoke("plan-interest", { plan });
      setSent(plan);
    } catch {
      setSent("error");
    }
  };
  const tick = (on: boolean) => (
    <span aria-label={on ? "Included" : "Not included"}>{on ? "✓" : "—"}</span>
  );
  return (
    <div className="site-page pricing-page">
      <p className="site-eyebrow">[ Pricing ]</p>
      <h1 className="text-3xl">Plans for your practice</h1>
      <p className="mt-2 text-slate-600">
        Start with a free audit. Upgrade any time — features unlock at once, and your data is always
        kept.
      </p>
      {sent && (
        <div className="mt-6">
          {sent === "error" ? (
            <Alert kind="error">We couldn't send that. Please email {SUPPORT_EMAIL} instead.</Alert>
          ) : (
            <Alert kind="success">
              Thanks — our team will contact you about {PLAN_LABEL[sent]}. You can follow it in Help
              & support, or email {SUPPORT_EMAIL}.
            </Alert>
          )}
        </div>
      )}
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {CARDS.map(([plan, intro, items]) => (
          <section
            key={plan}
            className={`site-card flex flex-col ${plan === "complete" ? "featured-plan" : ""}`}
          >
            <h2 className="text-lg">{PLAN_LABEL[plan]}</h2>
            <p className="mt-2 text-2xl font-semibold">
              {data.data?.settings[plan]?.price_label ?? (plan === "free" ? "Free" : "Contact us")}
            </p>
            <p className="mt-1 text-sm text-slate-600">{intro}</p>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
              {items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              {plan === "free" ? (
                <LinkButton to="/free-audit">Start free audit</LinkButton>
              ) : (
                <Button variant="secondary" onClick={() => talk(plan)}>
                  Talk to us
                </Button>
              )}
            </div>
          </section>
        ))}
      </div>
      <h2 className="mt-12 text-2xl">Compare plans</h2>
      <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200" role="region" aria-label="Plan comparison" tabIndex={0}>
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Features and limits by plan</caption>
          <thead>
            <tr className="border-b border-slate-200 text-left">
              <th scope="col" className="p-3">
                Feature
              </th>
              {PLANS.map((p) => (
                <th key={p} scope="col" className="p-3 text-center">
                  {PLAN_LABEL[p]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BASE_ROWS.map(([label, on]) => (
              <tr key={label} className="border-b border-slate-100">
                <th scope="row" className="p-3 text-left font-normal">
                  {label}
                </th>
                {on.map((v, i) => (
                  <td key={i} className="p-3 text-center">
                    {tick(v)}
                  </td>
                ))}
              </tr>
            ))}
            {(data.data?.features ?? []).map((f) => (
              <tr key={f.feature_key} className="border-b border-slate-100">
                <th scope="row" className="p-3 text-left font-normal">
                  {f.label}
                </th>
                <td className="p-3 text-center">{tick(false)}</td>
                <td className="p-3 text-center">{tick(f.in_essentials)}</td>
                <td className="p-3 text-center">{tick(f.in_complete)}</td>
              </tr>
            ))}
            {LIMIT_ROWS.map(([key, label, unit]) => (
              <tr key={key} className="border-b border-slate-100">
                <th scope="row" className="p-3 text-left font-normal">
                  {label}
                </th>
                {PLANS.map((p) => (
                  <td key={p} className="p-3 text-center">
                    {limitText(data.data?.settings[p]?.limits, key, unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-sm text-slate-600">
        Limits are set per plan and shown on your account. Compliance risks are always shown in full
        on every plan.
      </p>
    </div>
  );
}
