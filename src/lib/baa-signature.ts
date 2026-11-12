/** Match the entered name, but persist the signer's spelling in the standard form. */
export function normalizeBaaSignature(signature: string, name: string): string | null {
  const signer = name.trim();
  const signedName = signature.trim().match(/^\/s\/\s*(.+)$/i)?.[1];
  return signer && signedName?.toLowerCase() === signer.toLowerCase() ? `/s/ ${signer}` : null;
}
