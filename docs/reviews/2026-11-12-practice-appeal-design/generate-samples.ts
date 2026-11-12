import { letterPdf } from "../../../src/backend/fns/appeals.server";
import { deadlineSafeLetter } from "../../../src/lib/appeals/letters";
import { authorizationTemplate } from "../../../src/lib/appeals/authorization";
import { practiceLetter } from "../../../src/lib/appeals/correspondence";

const data = {
  practice: "Harborlight Dermatology — SYNTHETIC TEST",
  group_npi: "1234567893",
  provider: "Dr Morgan Example",
  provider_npi: "2222222222",
  payer: "Synthetic Medicare",
  claim_number: "TEST-1135",
  dos: "2026-10-01",
  cpt: "11102",
  modifiers: "59",
  units: 1,
  icd10: "L82.1",
  charge: 210.5,
  denied_amount: 180.25,
  carc: "197",
  rarc: "N115",
  denial_date: "2026-10-15",
  patient_name: "Alex Synthetic",
  patient_account: "TEST-0099",
};
const contact = {
  practice_address: "123 Fictional Way, Suite 200\nTestville, NY 10001",
  practice_phone: "212-555-0100",
  payer_address: "Appeals Correspondence\n456 Example Avenue\nAlbany, NY 12201",
  payer: data.payer,
  letter_date: "2026-11-12",
};
for (const [name, deadline, basis] of [
  ["on-time", "2026-11-14", "obtained"],
  ["late", "2026-11-10", "neither"],
] as const) {
  const text = deadlineSafeLetter(authorizationTemplate(basis), deadline, "2026-11-12");
  const body = practiceLetter(text, { ...data, appeal_deadline: deadline }, contact);
  const pdf = await letterPdf("Practice appeal letter", body);
  const filename = `synthetic-practice-appeal-${name}-v1.pdf`;
  await Bun.write(`docs/reviews/2026-11-12-practice-appeal-design/${filename}`, pdf);
  await Bun.write(`/mnt/documents/${filename}`, pdf);
  console.log(`${name}: ${pdf.length} bytes`);
}
