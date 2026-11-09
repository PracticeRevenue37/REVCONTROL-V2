export type ClaimFactor = {
  key: string;
  line_no: number;
  category: string;
  title: string;
  fix: string;
  points: number;
  blocking: boolean;
  evidence?: Record<string, unknown>;
};
export type ClaimLine = {
  line_no: number;
  cpt: string;
  modifiers: string[];
  units: number;
  icd10: string[];
  dos: string;
  auth_present: boolean;
};
export type ScrubClaim = {
  id: string;
  claim_ref: string;
  payer: string;
  dos: string;
  pos: string;
  rendering_npi: string;
  revision: number;
  score: number;
  status: string;
  factors: ClaimFactor[];
  coverage: { check: string; status: string; reason?: string }[];
  top_reasons: ClaimFactor[];
  lines: ClaimLine[];
  history_rate: number | null;
  history_n: number;
  checked_at: string | null;
};
export type ScrubSummary = {
  estimated: number;
  eligible_claims: number;
  fixed_submitted: number;
  week_start: string;
};
export type ScrubPolicy = {
  id: string;
  payer_id: string;
  payer_name: string;
  cpt: string;
  auth_required: boolean;
  filing_days: number;
  effective: string;
  expires: string | null;
  source: string;
};
