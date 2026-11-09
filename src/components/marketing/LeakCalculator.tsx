import { SPECIALTIES, SPECIALTY_LEAK_RATES, MONTHLY_CHARGES_PER_PROVIDER } from "@/lib/constants";
import { useState } from "react";
import { LinkButton } from "@/components/ui";
import { usd } from "@/lib/format";

const SPLIT: [string, number, string][] = [
  ["Denials", 40, "bg-accent-600"],
  ["Coding", 25, "bg-accent-500"],
  ["Underpayments", 20, "bg-brand-500"],
  ["Aged A/R", 15, "bg-brand-800"],
];

/** Illustrative only: 6–9% of annual billed charges, split by industry benchmarks. */
export function LeakCalculator() {
  const [providers, setProviders] = useState(3);
  const [monthly, setMonthly] = useState(120000);
  const [specialty, setSpecialty] = useState(SPECIALTIES[0]!);
  const outOfRange = monthly < 1000 || monthly > 10_000_000;
  const annual = Math.min(10_000_000, Math.max(1000, monthly)) * 12;
  const [rLow, rHigh] = SPECIALTY_LEAK_RATES[specialty] ?? SPECIALTY_LEAK_RATES["Other"]!;
  const low = annual * rLow,
    high = annual * rHigh;
  const perProvider = Math.min(10_000_000, Math.max(1000, monthly)) / providers;
  const providerHint =
    perProvider < MONTHLY_CHARGES_PER_PROVIDER[0]
      ? "Charges look low for this many providers. Check the monthly amount."
      : perProvider > MONTHLY_CHARGES_PER_PROVIDER[1]
        ? "Charges look high for this many providers. Check the provider count."
        : null;
  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-lg sm:p-6">
      <h2 className="text-xl sm:text-2xl">Revenue leak calculator</h2>
      <div className="mt-4 space-y-4">
        <label className="block">
          <span className="label">
            Providers: <strong className="tabular">{providers}</strong>
          </span>
          <input
            type="range"
            min={1}
            max={20}
            value={providers}
            onChange={(e) => setProviders(Number(e.target.value))}
            className="h-11 w-full accent-brand-700"
          />
        </label>
        <label className="block">
          <span className="label">Monthly billed charges ($)</span>
          <input
            className="input tabular"
            type="number"
            inputMode="numeric"
            step={1000}
            value={monthly}
            min={1000}
            max={10000000}
            onChange={(e) => setMonthly(Math.round(Number(e.target.value)) || 0)}
          />
          {outOfRange && (
            <span className="mt-1 block text-sm text-ink-muted">
              Enter an amount between $1,000 and $10,000,000 per month.
            </span>
          )}
        </label>
        <label className="block">
          <span className="label">Specialty</span>
          <select
            className="input"
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
          >
            {SPECIALTIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-5 rounded-lg bg-accent-50 p-4">
        <div className="text-sm font-medium text-accent-700">Estimated revenue lost per year</div>
        <div className="tabular font-serif text-3xl font-bold text-accent-700 sm:text-4xl">
          {usd(low)} – {usd(high)}
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full" aria-hidden>
          {SPLIT.map(([l, w, c]) => (
            <span key={l} className={c} style={{ width: `${w}%` }} />
          ))}
        </div>
        <ul className="mt-2 grid gap-x-3 gap-y-1 text-sm text-ink sm:grid-cols-2">
          {SPLIT.map(([l, w, c]) => (
            <li key={l} className="flex min-w-0 items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${c}`} />
                {l} {w}%
              </span>
              <span className="tabular shrink-0">{usd((((low + high) / 2) * w) / 100)}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-sm text-ink-muted">
        {specialty}: {Math.round(rLow * 100)}–{Math.round(rHigh * 100)}% of annual billed charges.
        {providerHint ? ` ${providerHint}` : ""}
      </p>
      <p className="mt-1 text-sm text-ink-muted">
        Illustrative range from industry benchmarks. Your free audit uses your real data.
      </p>
      <LinkButton to="/free-audit" className="risk-cta mt-4 w-full px-6 py-3 text-base">
        Find my exact number, free
      </LinkButton>
    </div>
  );
}
