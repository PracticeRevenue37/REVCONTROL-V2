import { SPECIALTIES, SPECIALTY_LEAK_RATES, MONTHLY_CHARGES_PER_PROVIDER } from "@/lib/constants";
import { useState } from "react";
import { LinkButton } from "@/components/ui";
import { usd } from "@/lib/format";
import { ArrowRight } from "lucide-react";
import { parseMonthlyCharges } from "./calculator-charges";

const SPLIT: [string, number, string][] = [
  ["Denials", 40, "leak-denials"],
  ["Coding", 25, "leak-coding"],
  ["Underpayments", 20, "leak-underpayments"],
  ["Aged A/R", 15, "leak-ar"],
];

/** Illustrative only: 6–9% of annual billed charges, split by industry benchmarks. */
export function LeakCalculator() {
  const [providers, setProviders] = useState(3);
  const [monthly, setMonthly] = useState(120000);
  const [specialty, setSpecialty] = useState(SPECIALTIES[0] ?? "Other");
  const outOfRange = monthly < 1000 || monthly > 10_000_000;
  const annual = Math.min(10_000_000, Math.max(1000, monthly)) * 12;
  const rates = SPECIALTY_LEAK_RATES[specialty] ?? SPECIALTY_LEAK_RATES["Other"];
  if (!rates) return null;
  const [rLow, rHigh] = rates;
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
    <div className="leak-calculator rounded-xl p-5 sm:p-6">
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
            className="leak-slider h-11 w-full"
          />
        </label>
        <label className="block">
          <span className="label">Monthly billed charges ($)</span>
          <input
            className="input tabular"
            type="text"
            inputMode="numeric"
            maxLength={14}
            value={`$${monthly.toLocaleString("en-US")}`}
            aria-invalid={outOfRange}
            aria-describedby={outOfRange ? "monthly-charge-error" : undefined}
            onChange={(e) => {
              const amount = parseMonthlyCharges(e.target.value);
              if (amount !== null) setMonthly(amount);
            }}
          />
          {outOfRange && (
            <span id="monthly-charge-error" className="leak-note mt-1 block text-sm">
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
      <div className="leak-result mt-5 rounded-lg p-4">
        <div className="text-sm font-medium">Estimated revenue lost per year</div>
        <div className="leak-estimate tabular font-sans font-bold">
          {usd(low)} – {usd(high)}
        </div>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full" aria-hidden>
          {SPLIT.map(([l, w, c]) => (
            <span key={l} className={c} style={{ width: `${w}%` }} />
          ))}
        </div>
        <ul className="leak-breakdown mt-3 grid gap-x-4 gap-y-2 text-sm">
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
      <p className="leak-note mt-3 text-sm">
        {specialty}: {Math.round(rLow * 100)}–{Math.round(rHigh * 100)}% of annual billed charges.
        {providerHint ? ` ${providerHint}` : ""}
      </p>
      <p className="leak-note mt-1 text-sm">
        Illustrative range from industry benchmarks. Your free audit uses your real data.
      </p>
      <LinkButton to="/free-audit" className="risk-cta mt-4 w-full px-6 py-3 text-base">
        Find my exact number, free
        <ArrowRight size={14} aria-hidden="true" />
      </LinkButton>
    </div>
  );
}
