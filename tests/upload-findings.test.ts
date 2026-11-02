import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { detectSpreadsheetType, mapColumns, recognizedHeaders, agingBucket } from '@/backend/fns/parse-file.server';
import { readUploadArchive } from '@/lib/upload-archive';
import { inspectUpload } from '@/lib/file-security';
import { uploadNameKey, practiceMismatch } from '@/lib/upload-checks';
import { MAX_UPLOAD_BYTES as browserLimit } from '@/lib/constants';

const cases: [string, string][] = [
  ['charge_detail', 'claim_id,patient_account,patient_name,patient_dob,payer,member_id,rendering_provider,rendering_npi,date_of_service,post_date,cpt,modifier,units,icd10,charge'],
  ['denial_report', 'remit_date,payer,claim_id,patient_account,patient_name,date_of_service,rendering_provider,cpt,modifier,units,charge,denial_code,denial_reason,work_status'],
  ['fee_schedule', 'payer,payer_id,cpt,description,modifier,allowed_amount,effective_date'],
  ['ar_aging', 'claim_id,patient_account,patient_name,payer,date_of_service,submit_date,balance,days_outstanding,aging_bucket,last_status'],
  ['staff_roster', 'name,role,credentials,npi,taxonomy,specialty,start_date,status,email'],
];
describe('Upload findings', () => {
  it('advertises the same 50 MiB limit as content validation', () => expect(browserLimit).toBe(52428800));
  it.each(cases)('detects sample %s headers', (type, header) => {
    expect(detectSpreadsheetType([header.split(',')])).toBe(type);
    expect(detectSpreadsheetType([header.replaceAll('_', ' ').split(',')])).toBe(type);
  });
  it('maps common PM-system exports without relying on filenames', () => {
    const headers = ['Encounter Number', 'Patient Account Number', 'Service From Date', 'Rendering Provider NPI', 'Insurance Carrier', 'HCPCS Code', 'Billed Amount', 'Modifier 1'];
    expect(detectSpreadsheetType([headers])).toBe('charge_detail');
    expect(mapColumns([headers], 'charge_detail').map.modifiers).toBe(7);
  });
  it('recognizes two-column roster and retains fallback for incomplete claims', () => {
    expect(detectSpreadsheetType([['first_name', 'last_name']])).toBe('staff_roster');
    expect(detectSpreadsheetType([['claim_id', 'cpt', 'modifier']])).toBeNull();
    expect(recognizedHeaders(['claim_id', 'cpt', 'mystery'])).toEqual(['claim_id', 'cpt']);
  });
  it('maps long-form aging boundaries without inventing balances', () => {
    expect([30,31,60,61,90,91,120,121].map(d => agingBucket('', String(d)))).toEqual(['0-30','31-60','31-60','61-90','61-90','91-120','91-120','120+']);
    expect(agingBucket('121+', '')).toBe('120+');
    expect(agingBucket('unknown', '')).toBeNull();
  });
  it('finds browser-copy suffix duplicates and keeps distinct filenames distinct', () => {
    expect(uploadNameKey('fee_schedule_bluecross (1).csv')).toBe(uploadNameKey('fee_schedule_bluecross.csv'));
    expect(uploadNameKey('staff_roster (2).csv')).toBe(uploadNameKey('staff_roster.csv'));
    expect(uploadNameKey('fee_schedule_medicare.csv')).not.toBe(uploadNameKey('fee_schedule_bluecross.csv'));
  });
  it('warns for foreign billing/provider NPIs, not a matching practice', () => {
    expect(practiceMismatch('1234567893', ['1111111111'], ['9999999999'], [])).toBe(true);
    expect(practiceMismatch('1234567893', ['1111111111'], [], ['2222222222'])).toBe(true);
    expect(practiceMismatch('1234567893', ['1111111111'], ['1234567893'], ['1111111111'])).toBe(false);
  });
  it('extracts TXT 837P and 835 members and reports ignored files', () => {
    const isa = 'ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *260101*1200*^*00501*000000001*0*P*:~';
    const edi837 = `${isa}GS*HC*S*R*20260101*1200*1*X*005010X222A1~ST*837*1~SE*2*1~GE*1*1~IEA*1*000000001~`;
    const edi835 = `${isa}ST*835*1~SE*2*1~IEA*1*000000001~`;
    const members = readUploadArchive(zipSync({ 'claims_837P.txt': strToU8(edi837), 'remittance_835.txt': strToU8(edi835), 'README.txt': strToU8('Synthetic'), 'expected.json': strToU8('{}') }));
    expect(members.map(m => m.name)).toEqual(['claims_837P.txt','remittance_835.txt','README.txt','expected.json']);
    expect(members.slice(0,2).map(m => inspectUpload(m.bytes ?? new Uint8Array()))).toEqual(['837P','835']);
    expect(members[2].status).toBe('ignored: metadata');
    expect(members[3].status).toBe('ignored: unsupported format');
  });
  it('rejects ZIP traversal, excess entries and oversized expansion', () => {
    expect(() => readUploadArchive(zipSync({ '../claims.csv': strToU8('a,b\n1,2') }))).toThrow('ZIP_PATH_REJECTED');
    expect(() => readUploadArchive(zipSync(Object.fromEntries(Array.from({length:101}, (_,i) => [`${i}.csv`, strToU8('a,b\n1,2')]))))).toThrow('ZIP_TOO_MANY_MEMBERS');
    const forged = zipSync({ 'a.csv': strToU8('a,b\n1,2') }, { level: 0 });
    new DataView(forged.buffer).setUint32(22, 52428801, true);
    expect(() => readUploadArchive(forged)).toThrow('ZIP_EXPANDED_SIZE_REJECTED');
  });
});