import { createFileRoute } from "@tanstack/react-router";
import { SAMPLE_REPORT } from "@/data/sampleReport";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { RcmReport } from "@/components/report-rcm/Report";
const row = (i: number) => ({ claim_number: `CLM${10000 + i}`, dos: "2026-03-0" + ((i % 9) + 1), cpt: "99214", modifiers: i % 3 ? null : "25", payer: "Blue Cross", billed: 180, allowed: 120, paid: 90, expected: 120, variance: 30 + i, denial_category: "Eligibility", appeal_deadline: `2026-0${(i % 9) + 1}-15` });
export const Route = createFileRoute("/rcm-pdf-test")({ ssr: false, component: () => <RcmReport report={buildRcmReport(SAMPLE_REPORT, { denials: Array.from({ length: 30 }, (_, i) => row(i)), underpayments: Array.from({ length: 8 }, (_, i) => row(i)) })} /> });
