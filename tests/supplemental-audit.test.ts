import { describe,expect,it,vi } from "vitest";
import { inspectUpload } from "@/lib/file-security";
import { parseAcknowledgements,isSupplementalUpload,rejectionReason } from "@/lib/supplemental-audit";
import { detectSpreadsheetType,mapColumns,rejectionRowsToRecords,tokenizeX12,x12Type,writePatientAr,writeRejections } from "@/backend/fns/parse-file.server";
import { allTemplatesZip } from "@/lib/upload-template-files";
import { unzipSync } from "fflate";
import { buildRcmReport } from "@/lib/report-to-rcm";
import { summaryFor } from "@/backend/fns/run-audit.server";
import type { ReportPayload } from "@/types";

const isa="ISA*00*          *00*          *ZZ*SYNTHETIC      *ZZ*RECEIVER       *261201*1200*^*00501*000000001*0*T*:~";
const edi=(body:string)=>isa+body+"IEA*1*000000001~";
describe("synthetic rejection ingestion",()=>{
 it("accepts 999 and keeps rejected transactions separate from claims",()=>{
  const text=edi("ST*999*1*005010X231A1~AK1*HC*42~AK2*837*123~IK3*NM1*12**8~IK5*R~AK9*R*1*1*0~SE*7*1~");
  expect(inspectUpload(new TextEncoder().encode(text))).toBe("999");
  expect(x12Type(text)).toBe("999");
  const tokens=tokenizeX12(text),records=parseAcknowledgements(tokens.segments,tokens.component,"999");
  expect(records).toHaveLength(1);expect(records[0]).toMatchObject({scope:"transaction",status:"rejected",claim_key:"42:123",code:"IK3-8"});
 });
 it("accepts 277CA claim rejections and accepted acknowledgements",()=>{
  const text=edi("ST*277*1*005010X214~NM1*PR*2*SYNTHETIC PAYER*****PI*EX1~HL*4*3*PT~TRN*2*SYN-1~STC*A7:21*20261201~HL*5*3*PT~TRN*2*SYN-2~STC*A2:20*20261201~SE*9*1~");
  expect(inspectUpload(new TextEncoder().encode(text))).toBe("277CA");expect(x12Type(text)).toBe("277CA");
  const t=tokenizeX12(text),records=parseAcknowledgements(t.segments,t.component,"277CA");
  expect(records.map(r=>[r.claim_key,r.scope,r.status])).toEqual([["SYN-1","claim","rejected"],["SYN-2","claim","accepted"]]);
  expect(records[0]?.rejected_at).toBe("2026-12-01");
 });
 it("rejects generic 277 status files that are not 277CA",()=>{
  expect(()=>inspectUpload(new TextEncoder().encode(edi("ST*277*1*005010X212~SE*2*1~")))).toThrow("EDI_TYPE_REJECTED");
 });
 it("recognizes all supplied headers and ignores Patient Name",()=>{
  const headers=["Claim ID","Patient Acct #","Patient Name","Payer","Payer ID","DOS","Submission Date","Rejection Date","Source","Rejection Code","Rejection Reason","Billed","Status","Resubmission Date","Days to Resolve / Days Open"];
  const rows=[headers,["SYN-1","SYN-ACCOUNT","SYNTHETIC PERSON","Example Payer","EX1","2026-11-25","2026-11-26","2026-11-27","Clearinghouse","A7:21","Missing subscriber SYNTHETIC PERSON","125","Fixed","2026-11-30","3"]];
  expect(detectSpreadsheetType(rows)).toBe("rejection_report");
  const map=mapColumns(rows,"rejection_report");expect(map.missing).toEqual([]);expect(Object.values(map.map)).not.toContain(2);
  const errors:{row:number;reason:string}[]=[];
  const records=rejectionRowsToRecords(rows.slice(1),map.map,1,errors);
  expect(errors).toEqual([]);expect(records[0]).toMatchObject({status:"fixed",resolution_days:3,rejected_at:"2026-11-27",resubmitted_at:"2026-11-30"});
  expect(JSON.stringify(records)).not.toContain("SYNTHETIC PERSON");
 });
 it("does not accept negative days or arbitrary statuses",()=>{
  const rows=[["Claim ID","Rejection Code","Status","Days Open"],["SYN-1","A7:21","Fixed","-1"],["SYN-2","A7:21","Something else","2"]],errors:{row:number;reason:string}[]=[];
  expect(rejectionRowsToRecords(rows.slice(1),mapColumns(rows,"rejection_report").map,1,errors)).toEqual([]);expect(errors).toHaveLength(2);
 });
 it("never saves new records when the server feature check is false",async()=>{
  const from=vi.fn(),db={rpc:async()=>({data:false,error:null}),from};
  await expect(writeRejections(db as never,"test-org","test-file",[])).rejects.toThrow("not enabled");
  await expect(writePatientAr(db as never,"test-org","test-file",[],{},[],1)).rejects.toThrow("not enabled");expect(from).not.toHaveBeenCalled();
 });
 it("excludes new templates from real-practice ZIP downloads",()=>{
  const real=Object.keys(unzipSync(allTemplatesZip(false))),test=Object.keys(unzipSync(allTemplatesZip(true)));
  expect(real).not.toContain("rejection-report-template.csv");expect(real).not.toContain("patient-ar-aging-template.csv");
  expect(test).toContain("rejection-report-template.csv");expect(test).toContain("patient-ar-aging-template.xlsx");
  expect(isSupplementalUpload("999")).toBe(true);expect(isSupplementalUpload("835")).toBe(false);
 });
 it("maps unknown codes from free text without retaining patient details",()=>{
  expect(rejectionReason("UNKNOWN","Missing subscriber Synthetic Jane")).toBe("Eligibility or subscriber information");
 });
 it.each([
  ["A6:254", "Provider identification"],
  ["A7:562", "Provider identification"],
  ["A7:33", "Eligibility or subscriber information"],
  ["A7:158", "Eligibility or subscriber information"],
  ["IK3*NM1*8 / IK4*9*67", "Eligibility or subscriber information"],
  ["A7:21", "Diagnosis information"],
  ["IK5*R", "Transaction syntax or implementation error"],
 ])("classifies %s before conflicting free text",(code,reason)=>{
  expect(rejectionReason(code,"Missing procedure code")).toBe(reason);
 });
 it("keeps unknown codes without evidence unclassified",()=>{
  expect(rejectionReason("A7:999")).toBe("Claim rejected before adjudication");
 });
 it("stores actual 277CA acceptance separately from resubmission",()=>{
  const t=tokenizeX12(edi("ST*277*1*005010X214~HL*4*3*PT~TRN*2*SYN-1~STC*A2:20*20261201~SE*5*1~"));
  expect(parseAcknowledgements(t.segments,t.component,"277CA")[0]).toMatchObject({accepted_at:"2026-12-01",resubmitted_at:null});
 });
 it("supplemental figures never change the existing 130-line $861.02 golden or AI summary",()=>{
  const p={meta:{practice:"Synthetic TEST",tier:1,period_start:"2026-11-01",period_end:"2026-11-30"},headline:{usd:861.02,buckets:{underpayments_usd:861.02},compliance:{}},underpayments:{lines:130,period_usd:861.02},findings:[],checks:[],kpis:[],revenue_cycle:{},workflow:{},compliance:{},denials:{},coding:{},bundling:{},scorecards:[]} as unknown as ReportPayload;
  const baseline=summaryFor(p),cover=buildRcmReport(p).pages[0]?.blocks;
  const snapshot={as_of:"2026-11-30",rejections:{status:"ok",submitted_claims:6,rejected_claims:4,rejection_rate_pct:66.67,average_days_to_fix:2.5,open:2,open_over_48h:1,fixed_over_48h:1,timing_unknown:0,rejected_transactions:1,denominator:"Synthetic cohort",top_reasons:[]},patient_ar:{status:"ok",as_of:"2026-11-30",total:1000,over_90_pct:20,over_120_pct:10,buckets:[],top_balances:[]},adjustments:{status:"no_data",records:0}} as NonNullable<ReportPayload["supplemental_audit"]>;
  p.supplemental_audit=snapshot;
  expect(summaryFor(p)).toEqual(baseline);expect(buildRcmReport(p).pages[0]?.blocks).toEqual(cover);
  expect(p.underpayments.lines).toBe(130);expect(p.underpayments.period_usd).toBe(861.02);expect(p.headline.usd).toBe(861.02);
 });
});