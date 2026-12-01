import { beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applyPayments, mapColumns, parse835, parse837P, parseCsv, processFile, readSpreadsheet, rejectionRowsToRecords, resolveClaimVersions } from "@/backend/fns/parse-file.server";

const input = (name: string) => readFileSync(new URL(`./fixtures/az-family/${name}`, import.meta.url));
const zip = unzipSync(input("Synthetic_PreRun_Ready_v2.zip"));
const submissions = Object.entries(zip).filter(([n]) => n.endsWith(".837")).flatMap(([,b]) => parse837P(strFromU8(b)));
const claims = resolveClaimVersions(submissions).filter(c => !c.voided).map(c => c.winner);
const rejectionRows = readSpreadsheet(input("Rejections_Report_ABC_masked.xlsx"), "rejections.xlsx");
const rejectionMap = mapColumns(rejectionRows,"rejection_report");
const rejectionErrors: {row:number;reason:string}[]=[];
const rejections = rejectionRowsToRecords(rejectionRows.slice(rejectionMap.headerIndex+1),rejectionMap.map,rejectionMap.headerIndex+1,rejectionErrors);
const fees = readSpreadsheet(input("Sonoran_fee_schedule.xlsx"),"fees.xlsx");
const feeMap = mapColumns(fees,"fee_schedule");
const org="synthetic-org";
const payerId = (name:string) => name.trim().toUpperCase();
type Row = Record<string,unknown>;
const lineRows: Row[] = claims.flatMap(c=>c.lines.map(l=>({ ...l,id:`${c.claim_number}:${l.line_no}`,claim_id:c.claim_number,org_id:org,claims:{claim_number:c.claim_number,payer_id:payerId(c.payer)}})));
const tables: Record<string,Row[]> = {
  files:Object.keys(zip).filter(n=>n.endsWith(".835")).map(n=>({id:n,original_name:n,detected_type:"835",org_id:org,status:"parsed"})),
  claim_lines:lineRows,
  payers:[...new Map(claims.map(c=>[payerId(c.payer),{id:payerId(c.payer),org_id:org,name:c.payer,payer_id_edi:c.payer_id_edi,standard_confirmed:true,confirmed:true}])).values()],
  remits:[],denials:[],
  organizations:[{id:org,group_npi:null,pm_system:null}],column_mappings:[],
  providers:[],audit_log:[],
};

// In-memory transport only; payment matching, carry-forward handling and writes use the production writer.
const db={from(table:string){
  const rows=tables[table];if(!rows)throw new Error(`Unexpected table ${table}`);
  let mode="select",values:Row[]=[],filters:((r:Row)=>boolean)[]=[],range=[0,Number.MAX_SAFE_INTEGER],conflict="id",single=false;
  const result=()=>{
    if(mode==="upsert" || mode==="insert")for(const value of values){const found=mode==="upsert"?rows.find(r=>r[conflict]===value[conflict]):undefined;if(found)Object.assign(found,value);else rows.push({id:`${table}:${rows.length+1}`,...value});}
    if(mode==="update")for(const row of rows.filter(r=>filters.every(f=>f(r))))Object.assign(row,values[0]);
    if(mode==="delete")for(let i=rows.length-1;i>=0;i--){const row=rows[i];if(row && filters.every(f=>f(row)))rows.splice(i,1);}
    const selected=rows.filter(r=>filters.every(f=>f(r))).slice(range[0],(range[1]??0)+1);
    return {data:single?(selected[0]??null):selected,error:null};
  };
  const q={select(){return q;},order(){return q;},or(){return q;},limit(){return q;},is(k:string,v:unknown){filters.push(r=>v===null?r[k]==null:r[k]===v);return q;},eq(k:string,v:unknown){filters.push(r=>r[k]===v);return q;},in(k:string,v:unknown[]){filters.push(r=>v.includes(r[k]));return q;},range(a:number,b:number){range=[a,b];return q;},
    insert(v:Row|Row[]){mode="insert";values=Array.isArray(v)?v:[v];return q;},upsert(v:Row[],o:{onConflict:string}){mode="upsert";values=v;conflict=o.onConflict;return q;},update(v:Row){mode="update";values=[v];return q;},delete(){mode="delete";return q;},single(){single=true;return q;},maybeSingle(){single=true;return q;},
    then(resolve:(r:ReturnType<typeof result>)=>unknown){return Promise.resolve(result()).then(resolve);}};
  return q;
},rpc:async(fn:string,args:Record<string,unknown>)=>({data:fn==="bind_upload_content"?args["p_file"]:null,error:null}),
storage:{from:()=>({download:async(path:string)=>{const bytes=zip[path];if(!bytes)throw new Error("Missing golden input");return {data:new Blob([bytes.slice().buffer]),error:null};}})},
} as unknown as SupabaseClient;
beforeAll(async()=>{
  for(const [name,bytes] of Object.entries(zip).filter(([n])=>n.endsWith(".835"))){
    const errors:{row:number;reason:string}[]=[];
    await applyPayments(db,org,name,parse835(strFromU8(bytes)),errors,new Map());
    if(errors.length)throw new Error(`Golden payment matching failed: ${errors.length} rows`);
  }
  tables["files"]?.push({id:"denial_report.csv",org_id:org,original_name:"denial_report.csv",storage_path:"denial_report.csv",detected_type:"denial_report",intake_purpose:"audit",status:"uploaded"});
  const denialResult=await processFile(db,"denial_report.csv",true);
  if(denialResult.status!=="parsed")throw new Error("Golden denial report failed to import");
},60000);

describe("Az synthetic source golden (no database or provider calls)",()=>{
  it("seals the supplied original bytes",()=>{
    const hashes:Record<string,string>={"Synthetic_PreRun_Ready_v2.zip":"a03149878aec182fa61e37cc7269580635f86ef7a4dad0cf6e223fbd8ac5195f","Sonoran_fee_schedule.xlsx":"f75f17f336851685595c663358022fdd9a240ec1d04ccccd501148b8cb938878","Rejections_Report_ABC_masked.xlsx":"841e0962da20e4b4f276bc5af7e1b00a2390b768bc3e2fa6f8892c075140c42f","ar_aging_by_payer.csv":"99e5dc7684595512eefe6161f30809225d0af5e8617cb6cac8d650f2114015c2"};
    for(const [name,hash] of Object.entries(hashes))expect(createHash("sha256").update(input(name)).digest("hex")).toBe(hash);
  });
  it("keeps 1,147 latest claims, 2,022 lines and $252,315 billed from 1,251 submissions",()=>{
    expect(submissions).toHaveLength(1251);expect(claims).toHaveLength(1147);expect(lineRows).toHaveLength(2022);
    expect(lineRows.reduce((s,l)=>s+Math.round(Number(l["charge"])*100),0)).toBe(25231500);
  });
  it("matches 82 remittance files to $102,189.95 paid",()=>{
    expect(tables["files"]?.filter(f=>f["detected_type"]==="835")).toHaveLength(82);
    expect(tables["remits"]?.reduce((s,r)=>s+Math.round(Number(r["paid"])*100),0)).toBe(10218995);
    const parsed835 = Object.entries(zip).filter(([n])=>n.endsWith(".835")).flatMap(([,b])=>parse835(strFromU8(b)));
    expect(parsed835).toHaveLength(1896);
    expect(parsed835.filter(r=>(r.cas_adjustments?.length??0)>0)).toHaveLength(1896);
    expect(tables["remits"]).toHaveLength(1804);
  });
  it("keeps 139 denied claims: 110 full and 29 partial",()=>{
    const denied=new Set(tables["denials"]?.map(d=>String(d["claim_line_id"])));
    const states=claims.map(c=>({n:c.lines.length,denied:c.lines.filter(l=>denied.has(`${c.claim_number}:${l.line_no}`)).length}));
    expect(states.filter(s=>s.denied>0)).toHaveLength(139);expect(states.filter(s=>s.denied===s.n)).toHaveLength(110);expect(states.filter(s=>s.denied>0&&s.denied<s.n)).toHaveLength(29);
  });
  it("uses all 107 supplied payer rates and finds zero positive paid-line allowance variances",()=>{
    expect(feeMap.missing).toEqual([]);expect(fees.slice(1)).toHaveLength(107);
    const rates=new Map(fees.slice(1).map(r=>[`${payerId(r[feeMap.map["payer"]??-1]??"")}|${r[feeMap.map["cpt"]??-1]}`,Number(r[feeMap.map["rate"]??-1])]));
    const positive:number[]=[];
    for(const r of tables["remits"]??[]){
      if(Number(r["paid"])<=0)continue;
      const line=lineRows.find(l=>l["id"]===r["claim_line_id"]);if(!line)throw new Error("Missing golden charge line");
      const rate=rates.get(`${payerId(String(r["payer_id"]))}|${String(line["cpt"])}`);if(rate===undefined)throw new Error("Paid line has no golden contracted rate");
      const variance=Math.round((rate*Number(line["units"])-Number(r["allowed"]))*100);if(variance>0)positive.push(variance);
    }
    expect(positive).toHaveLength(0);expect(positive.reduce((s,v)=>s+v,0)).toBe(0);
  });
  it("imports 69 rejection claims, 11 open, 58 fixed, 53 late, average 5.78 days and rate 6.02%",()=>{
    expect(rejectionErrors).toEqual([]);expect(rejections).toHaveLength(69);
    const fixed=rejections.filter(r=>r.status==="fixed");expect(fixed).toHaveLength(58);expect(rejections.filter(r=>r.status==="open")).toHaveLength(11);
    expect(fixed.filter(r=>Number(r.resolution_days)>2)).toHaveLength(53);
    expect(Number((fixed.reduce((s,r)=>s+Number(r.resolution_days),0)/fixed.length).toFixed(2))).toBe(5.78);
    expect(Number((100*rejections.length/claims.length).toFixed(2))).toBe(6.02);
  });
  it("has the corrected $43,357.90 A/R with the exact five supplied expected buckets",()=>{
    const bytes=zip["ar_aging_by_payer.csv"];if(!bytes)throw new Error("Missing golden A/R file");
    const rows=parseCsv(strFromU8(bytes)).slice(1);expect(rows).toHaveLength(8);
    const buckets=[3,4,5,6,7].map(i=>rows.reduce((s,r)=>s+Math.round(Number(r[i])*100),0));
    expect(buckets).toEqual([1544235,637040,225863,198500,1730152]);
    expect(buckets.reduce((s,n)=>s+n,0)).toBe(4335790);
  });
  it("keeps all ten 96127/G0439 claims",()=>expect(claims.filter(c=>c.lines.some(l=>l.cpt==="96127")&&c.lines.some(l=>l.cpt==="G0439"))).toHaveLength(10));
  it("uses the later submission/DOS date, 30/45 days and keeps 11 rejected-open claims separate",()=>{
    const byId=new Map(lineRows.map(l=>[String(l["id"]),String(l["claim_id"])]));
    const responded=new Set((tables["remits"]??[]).map(r=>byId.get(String(r["claim_line_id"]))));
    const rejectedOpen=new Set(rejections.filter(r=>r.status==="open"||r.status==="rejected").map(r=>r.claim_key));
    const asOf=Date.parse("2026-11-30");
    const overdue=claims.filter(c=>{
      if(responded.has(c.claim_number)||rejectedOpen.has(c.claim_number))return false;
      const start=[c.dos,(c.submitted_at??c.created??"").slice(0,10)].sort().at(-1);
      if(!start)return false;
      return (asOf-Date.parse(start))/86400000 >= (c.financial_class==="Medicaid"?45:30);
    });
    expect(rejectedOpen.size).toBe(11);expect(overdue).toHaveLength(34);
    expect(overdue.reduce((s,c)=>s+c.lines.reduce((n,l)=>n+Math.round(l.charge*100),0),0)).toBe(729000);
    const count=(name:string)=>overdue.filter(c=>c.payer===name).length;
    expect([count("MEDICARE PART B NORIDIAN JF"),count("MERCY CARE AHCCCS"),count("AETNA"),count("BLUE CROSS BLUE SHIELD OF ARIZONA"),count("UNITEDHEALTHCARE"),count("HUMANA MEDICARE ADVANTAGE"),count("CIGNA")]).toEqual([8,7,5,5,4,3,2]);
  });
});