import { letterPdf } from "../../../src/backend/fns/appeals.server";
import { deadlineSafeLetter, fillLetter } from "../../../src/lib/appeals/letters";
import { authorizationTemplate } from "../../../src/lib/appeals/authorization";
const data = { practice: "Harborlight Dermatology — SYNTHETIC TEST", group_npi: "1234567893", provider: "Dr Morgan Example", provider_npi: "2222222222", payer: "Synthetic Medicare", claim_number: "TEST-1135", dos: "2026-10-01", cpt: "11102", modifiers: "59", units: 1, icd10: "L82.1", charge: 210.50, denied_amount: 180.25, carc: "197", rarc: "N115", denial_date: "2026-10-15", appeal_deadline: "2026-11-10", patient_name: "Alex Synthetic", patient_account: "TEST-0099" };
const text = deadlineSafeLetter(authorizationTemplate("obtained"), data.appeal_deadline, "2026-11-12");
const bytes = await letterPdf("Appeal — Authorization · SYNTHETIC SAMPLE", fillLetter(text, data));
await Bun.write("docs/reviews/2026-11-12-appeal-business-letter/synthetic-letter-v1.pdf", bytes);
await Bun.write("/mnt/documents/synthetic-appeal-letter-v1.pdf", bytes);
console.log("Synthetic actual-renderer PDF:", bytes.length, "bytes");
