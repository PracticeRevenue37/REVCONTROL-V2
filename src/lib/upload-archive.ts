import { inflateSync } from "fflate";
import { MAX_UPLOAD_BYTES } from "./file-security";

export const ZIP_LIMITS = {
  files: 100,
  totalBytes: 500 * 1024 * 1024,
  ratio: 100,
  ratioFloorBytes: 64 * 1024,
};
export type ArchiveMember = { name: string; status?: string; read?: () => Uint8Array };

/** Readable reasons for a rejected ZIP, keyed by the error code thrown below. */
export const ZIP_ERROR_TEXT: Record<string, string> = {
  ZIP_INVALID: "This ZIP is damaged or incomplete. Please download it again.",
  ZIP_SIZE_MISMATCH: "This ZIP is damaged or incomplete. Please download it again.",
  ZIP_ENCRYPTED: "This ZIP is password-protected. Upload it without a password.",
  ZIP_TOO_MANY_MEMBERS: `This ZIP has more than ${ZIP_LIMITS.files} files. Split it into smaller ZIPs.`,
  ZIP_EXPANDED_SIZE_REJECTED: "This ZIP unpacks to more than 500 MB. Split it into smaller ZIPs.",
  ZIP_RATIO_REJECTED:
    "This ZIP was rejected because a file inside is compressed suspiciously far (over 100:1).",
  ZIP_PATH_REJECTED: "This ZIP was rejected because a file inside has an unsafe path.",
  ZIP_EMPTY: "The ZIP file has no files in it.",
};

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Reads the central directory (reliable sizes even for streamed ZIPs) and enforces all limits
 * before inflating anything. Members inflate one at a time via read(), capped at the declared size.
 */
export function readUploadArchive(bytes: Uint8Array, includeHidden = false): ArchiveMember[] {
  if (bytes.length > MAX_UPLOAD_BYTES) throw new Error("ZIP_SIZE_REJECTED");
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--)
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  if (eocd < 0) throw new Error("ZIP_INVALID");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const directoryEnd = p + v.getUint32(eocd + 12, true);
  if (
    eocd + 22 + v.getUint16(eocd + 20, true) !== bytes.length ||
    directoryEnd !== eocd ||
    v.getUint16(eocd + 4, true) !== 0 ||
    v.getUint16(eocd + 6, true) !== 0 ||
    v.getUint16(eocd + 8, true) !== count
  )
    throw new Error("ZIP_INVALID");
  if (count === 0xffff || p === 0xffffffff) throw new Error("ZIP_INVALID"); // ZIP64 is far beyond our size limits
  const members: ArchiveMember[] = [];
  let total = 0,
    files = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > directoryEnd || v.getUint32(p, true) !== 0x02014b50)
      throw new Error("ZIP_INVALID");
    const flags = v.getUint16(p + 8, true),
      method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true),
      size = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true),
      elen = v.getUint16(p + 30, true),
      clen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const crc = v.getUint32(p + 16, true);
    if (
      p + 46 + nlen + elen + clen > directoryEnd ||
      local + 30 > v.getUint32(eocd + 16, true) ||
      v.getUint32(local, true) !== 0x04034b50
    )
      throw new Error("ZIP_INVALID");
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    if (
      start + csize > v.getUint32(eocd + 16, true) ||
      v.getUint16(local + 8, true) !== method ||
      v.getUint16(local + 6, true) & 1
    )
      throw new Error("ZIP_INVALID");
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (new RegExp(String.raw`^[/\\]|^[a-z]:|\\|(^|/)\.\.(/|$)|\x00`, "i").test(name))
      throw new Error("ZIP_PATH_REJECTED");
    if (name.endsWith("/")) continue; // folder entry
    if (flags & 1) throw new Error("ZIP_ENCRYPTED");
    if (++files > ZIP_LIMITS.files) throw new Error("ZIP_TOO_MANY_MEMBERS");
    total += size;
    if (total > ZIP_LIMITS.totalBytes) throw new Error("ZIP_EXPANDED_SIZE_REJECTED");
    if (size > ZIP_LIMITS.ratioFloorBytes && size > ZIP_LIMITS.ratio * Math.max(csize, 1))
      throw new Error("ZIP_RATIO_REJECTED");
    const member: ArchiveMember = { name };
    members.push(member);
    if (!includeHidden && /(^|\/)(__MACOSX\/|\.)/.test(name)) {
      member.status = "ignored: hidden";
      continue;
    }
    if (/\.zip$/i.test(name)) member.status = "Skipped: nested ZIPs are not allowed";
    if (size > MAX_UPLOAD_BYTES) {
      member.status = "Skipped: file is larger than 50 MB";
      continue;
    }
    if (method !== 0 && method !== 8) {
      member.status = "Skipped: not a supported report";
      continue;
    }
    member.read = () => {
      const raw = bytes.subarray(start, start + csize);
      let out: Uint8Array;
      try {
        out = method === 0 ? raw.slice() : inflateSync(raw, { out: new Uint8Array(size) });
      } catch {
        throw new Error("ZIP_INVALID");
      }
      if (out.length !== size || crc32(out) !== crc) throw new Error("ZIP_SIZE_MISMATCH");
      return out;
    };
  }
  if (p !== directoryEnd) throw new Error("ZIP_INVALID");
  if (!files) throw new Error("ZIP_EMPTY");
  return members;
}
