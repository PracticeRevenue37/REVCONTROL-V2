import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";

export class BaaPdfError extends Error {}

export async function pdfHash(bytes: Uint8Array) {
  if (
    !bytes.length ||
    bytes.length > 10 * 1024 * 1024 ||
    new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-"
  )
    throw new BaaPdfError("BAA_PDF_INVALID");
  try {
    const pdf = await PDFDocument.load(bytes);
    if (!pdf.getPageCount()) throw new Error();
  } catch {
    throw new BaaPdfError("BAA_PDF_INVALID");
  }
  const hash = await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Never render or infer a missing hash here: it is signed-record evidence. */
export async function storedBaaPdf(
  db: SupabaseClient,
  orgId: string,
  agreementId: string,
  path: string,
) {
  if (path !== `${orgId}/baa/${agreementId}.pdf`) throw new BaaPdfError("BAA_PDF_PATH_INVALID");
  const { data: details, error } = await db
    .from("baa_acceptance_details")
    .select("pdf_sha256")
    .eq("agreement_id", agreementId)
    .maybeSingle();
  if (error) throw new BaaPdfError("BAA_PDF_READ_FAILED");
  if (!details?.pdf_sha256 || !/^[a-f0-9]{64}$/i.test(details.pdf_sha256))
    throw new BaaPdfError("BAA_PDF_HASH_MISSING");
  const bucket = await db.storage.getBucket("uploads");
  if (bucket.error || bucket.data?.public !== false) throw new BaaPdfError("BAA_PDF_READ_FAILED");
  const file = await db.storage.from("uploads").download(path);
  if (file.error || !file.data) throw new BaaPdfError("BAA_PDF_LOAD_FAILED");
  if (file.data.size > 10 * 1024 * 1024) throw new BaaPdfError("BAA_PDF_INVALID");
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  if ((await pdfHash(bytes)) !== details.pdf_sha256.toLowerCase())
    throw new BaaPdfError("BAA_PDF_HASH_MISMATCH");
  return bytes;
}
