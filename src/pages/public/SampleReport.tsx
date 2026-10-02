import { RcmReport } from "@/components/report-rcm/Report";
import { demoHearingReport } from "@/data/demoHearingReport";

/** Public example report with fictional data (never calls the database). */
export default function SampleReport() {
  return <RcmReport report={demoHearingReport} sample />;
}
