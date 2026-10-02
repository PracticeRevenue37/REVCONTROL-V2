import { FileLock2, KeyRound, ScrollText, ShieldCheck, Trash2, Bot } from "lucide-react";
import { LinkButton } from "@/components/ui";

const ITEMS: [typeof ShieldCheck, string, string][] = [
  [ShieldCheck, "We sign a BAA before any upload", "Your uploads stay locked until your practice signs a Business Associate Agreement. We act as your business associate under HIPAA from the first file."],
  [FileLock2, "Encryption everywhere", "Data is encrypted in transit (TLS) and at rest. Patient account numbers, names and chart note text are additionally field-encrypted."],
  [KeyRound, "Minimum necessary access", "Each practice sees only its own data. Our staff use multi-factor sign-in, see only the practices assigned to them, and sales staff never see patient-level data."],
  [ScrollText, "Every access is logged", "Every view, download and change of protected information is written to an append-only audit log."],
  [Trash2, "Retention and deletion", "Raw files and chart notes from practices that do not become clients are deleted 90 days after the report. You can request deletion any time in Settings."],
  [Bot, "How AI is used", "AI writes summaries from aggregate numbers and helps certified coders review charts, using de-identified note text. All dollar calculations are done by rules in code, and a coder decides every chart finding."],
];

export default function Security() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl">Security and HIPAA</h1>
      <p className="mt-2 text-slate-600">Plain-language answers about how we protect your practice's data.</p>
      <div className="mt-8 space-y-6">
        {ITEMS.map(([Icon, t, d]) => (
          <div key={t} className="flex gap-4 rounded-lg border border-slate-200 p-5">
            <Icon className="h-7 w-7 flex-none text-brand-700" />
            <div><h2 className="text-lg">{t}</h2><p className="mt-1 text-sm text-slate-600">{d}</p></div>
          </div>
        ))}
      </div>
      <div className="mt-10"><LinkButton to="/free-audit">Get your free audit</LinkButton></div>
    </div>
  );
}
