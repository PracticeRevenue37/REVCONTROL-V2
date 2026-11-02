import { Unzip, UnzipInflate } from 'fflate';
import { MAX_UPLOAD_BYTES } from './file-security';

export type ArchiveMember = { name: string; bytes?: Uint8Array; status?: string };
/** Bound both advertised and actual output; never trust a ZIP's size metadata. */
export function readUploadArchive(bytes: Uint8Array): ArchiveMember[] {
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error('ZIP_SIZE_REJECTED');
  const members: ArchiveMember[] = [];
  let declared = 0, actual = 0, entries = 0;
  const unzip = new Unzip(file => {
    if (++entries > 100) throw new Error('ZIP_TOO_MANY_MEMBERS');
    if (/^[\/\\]|\\|(^|\/)\.\.(\/|$)|\x00/.test(file.name)) throw new Error('ZIP_PATH_REJECTED');
    if (file.originalSize === undefined || file.originalSize < 0 || !Number.isFinite(file.originalSize)) throw new Error('ZIP_SIZE_UNKNOWN');
    const originalSize = file.originalSize;
    declared += originalSize;
    if (declared > MAX_UPLOAD_BYTES) throw new Error('ZIP_EXPANDED_SIZE_REJECTED');
    if (file.name.endsWith('/')) return;
    const member: ArchiveMember = { name: file.name };
    members.push(member);
    if (/(^|\/)(__MACOSX|\.)/.test(file.name) || /(?:^|\/)readme(?:\.[^/]*)?$/i.test(file.name)) {
      member.status = 'ignored: metadata'; return;
    }
    if (!/\.(csv|txt|835|837|edi)$/i.test(file.name)) { member.status = 'ignored: unsupported format'; return; }
    const chunks: Uint8Array[] = [];
    let size = 0;
    file.ondata = (error, data, final) => {
      if (error) throw new Error('ZIP_MEMBER_REJECTED');
      size += data.length; actual += data.length;
      if (size > originalSize || actual > MAX_UPLOAD_BYTES) { file.terminate(); throw new Error('ZIP_EXPANDED_SIZE_REJECTED'); }
      chunks.push(data);
      if (final) {
        if (size !== originalSize) throw new Error('ZIP_SIZE_MISMATCH');
        const output = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
        member.bytes = output;
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (let offset = 0; offset < bytes.length; offset += 65536) {
    unzip.push(bytes.subarray(offset, offset + 65536), offset + 65536 >= bytes.length);
  }
  if (!members.length) throw new Error('ZIP_EMPTY');
  if (members.some(m => !m.status && !m.bytes)) throw new Error('ZIP_INCOMPLETE');
  return members;
}