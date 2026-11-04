import type { SupabaseClient } from '@supabase/supabase-js';
import { ICD10_RELEASES, parseIcd10Order, type Icd10Release } from '@/lib/icd10-releases';

/** All rows stay isolated behind loading status until database completeness checks succeed. */
export async function stageIcd10Release(db: SupabaseClient, release: Icd10Release, bytes: Uint8Array) {
  const spec = ICD10_RELEASES[release];
  const rows = parseIcd10Order(new TextDecoder().decode(bytes));
  if (rows.length !== spec.rows || rows.filter((row) => row.billable).length !== spec.billable) throw new Error('ICD10_RELEASE_INCOMPLETE');
  const checksum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(bytes).buffer)), (b) => b.toString(16).padStart(2, '0')).join('');
  const begin = await db.rpc('icd10_release_begin', { p_release: release, p_checksum: checksum });
  if (begin.error) throw new Error('ICD10_RESERVE_FAILED');
  if (!begin.data) return { dataset: 'icd10', version: release, rows: rows.length, checksum, alreadyActive: true };
  try {
    for (let offset = 0; offset < rows.length; offset += 500) {
      const part = rows.slice(offset, offset + 500).map((row) => ({ ...row, release_id: release }));
      const write = await db.from('ref_icd10_release_codes').upsert(part, { onConflict: 'release_id,code' });
      if (write.error) throw new Error('ICD10_STAGE_FAILED');
    }
    const activated = await db.rpc('icd10_release_activate', { p_release: release });
    if (activated.error) throw new Error('ICD10_ACTIVATE_FAILED');
    return { dataset: 'icd10', version: release, rows: rows.length, checksum };
  } catch (error) {
    await db.rpc('icd10_release_fail', { p_release: release });
    throw error;
  }
}