const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, " ");

/** Match the entered name (with or without a /s/ prefix), persisting the signer's spelling in the standard form. */
export function normalizeBaaSignature(signature: string, name: string): string | null {
  const signer = name.trim();
  const signedName = signature.trim().replace(/^\/s\/\s*/i, "");
  return signer &&
    signedName &&
    collapseSpaces(signedName).toLowerCase() === collapseSpaces(signer).toLowerCase()
    ? `/s/ ${signer}`
    : null;
}
