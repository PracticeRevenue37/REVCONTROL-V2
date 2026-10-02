import { SAMPLE_REPORT } from "@/data/sampleReport";
import { ReportView } from "@/components/report/ReportView";
import { Alert, LinkButton } from "@/components/ui";

/** Public example report with fictional data (never calls the database). */
export default function SampleReport() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6"><Alert kind="warning" title="Sample report">Fictional practice and data for illustration only.</Alert></div>
      <h1 className="mb-6 text-2xl">Revenue audit report · Maple Grove Dermatology</h1>
      <ReportView p={SAMPLE_REPORT} readOnly liveData={false}
        cta={<div className="rounded-lg bg-brand-800 p-6 text-white"><div className="text-lg font-semibold">Want this report for your practice?</div>
          <LinkButton to="/free-audit" variant="secondary" className="mt-3">Get your free audit</LinkButton></div>} />
    </div>
  );
}
