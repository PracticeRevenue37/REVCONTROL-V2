import { describe, expect, it } from 'vitest';
import { ICD10_RELEASES, identifyIcd10Release, parseIcd10Order } from '@/lib/icd10-releases';
describe('official ICD-10 release boundaries', () => {
  it('October FY2026 covers October 1 through March 31', () => {
    expect(ICD10_RELEASES['FY2026-October'].start).toBe('2025-10-01');
    expect(ICD10_RELEASES['FY2026-October'].end).toBe('2026-04-01');
  });
  it('April FY2026 covers April 1 through September 30', () => {
    expect(ICD10_RELEASES['FY2026-April'].start).toBe('2026-04-01');
    expect(ICD10_RELEASES['FY2026-April'].end).toBe('2026-10-01');
  });
  it('FY2027 begins October 1 without upload-date inference', () => {
    expect(ICD10_RELEASES['FY2027-October'].start).toBe('2026-10-01');
    expect(identifyIcd10Release('arbitrary.csv', null)).toBeUndefined;
  });
  it('requires an identifiable official release rather than today', () => {
    expect(() => identifyIcd10Release('arbitrary.csv', null)).toThrow('ICD10_RELEASE_REQUIRED');
    expect(identifyIcd10Release('icd10cm_order_2026.txt', null)).toBe('FY2026-October');
    expect(identifyIcd10Release('icd10cm_order_2026.txt', 'FY2026-April')).toBe('FY2026-April');
  });
  it('rejects damaged order records', () => {
    expect(() => parseIcd10Order('bad row')).toThrow('ICD10_ORDER_INVALID');
  });
});