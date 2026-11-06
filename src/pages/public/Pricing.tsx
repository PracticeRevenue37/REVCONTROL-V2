import { supabase } from "@/lib/supabase";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { useAsync } from "@/lib/hooks";
import { COMPLETE_EXTRAS, ESSENTIALS_EXTRAS, FREE_FEATURES, PLAN_LABEL, type Plan } from "@/lib/plans";
import { Button, LinkButton } from "@/components/ui";

const CARDS: [Plan, string, string[]][] = [
  ["free", "One audit per 12 months", FREE_FEATURES],
  ["essentials", "Everything in Free Audit, plus", ESSENTIALS_EXTRAS],
  ["complete", "Everything in Essentials, plus", COMPLETE_EXTRAS],
];

export default function Pricing() {
  const prices = useAsync(async () => Object.fromEntries(((await supabase.from("plan_settings").select("plan,price_label")).data ?? []).map((r) => [r.plan, r.price_label])), []);
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl">Plans for your practice</h1>
      <p className="mt-2 text-slate-600">Start with a free audit. Upgrade any time — features unlock at once, and your data is always kept.</p>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {CARDS.map(([plan, intro, items]) => (
          <section key={plan} className={`rounded-lg border p-6 ${plan === "complete" ? "border-accent border-2" : "border-slate-200"}`}>
            <h2 className="text-lg">{PLAN_LABEL[plan]}</h2>
            <p className="mt-2 text-2xl font-semibold">{prices.data?.[plan] ?? (plan === "free" ? "Free" : "Contact us")}</p>
            <p className="mt-1 text-sm text-slate-600">{intro}</p>
            <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>
            <div className="mt-6">{plan === "free" ? <LinkButton to="/free-audit">Start free audit</LinkButton> : <Button variant="secondary" onClick={() => { window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`REVLENS ${PLAN_LABEL[plan]} plan`)}`; }}>Talk to us</Button>}</div>
          </section>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-600">Limits (users, appeal letters, scrubber claims, chart reviews, Audit Guide messages) are set per plan and shown on your account. Compliance risks are always shown in full on every plan.</p>
    </div>
  );
}
