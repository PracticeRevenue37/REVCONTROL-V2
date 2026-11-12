import { BAA_VERSION } from "./constants";

/** Historical acceptances never stand in for the current agreement. */
export function currentBaa<T extends { baa_version: string; signed_at: string }>(
  agreements: readonly T[],
): T | undefined {
  return agreements
    .filter((agreement) => agreement.baa_version === BAA_VERSION)
    .reduce<T | undefined>(
      (latest, agreement) =>
        !latest || agreement.signed_at > latest.signed_at ? agreement : latest,
      undefined,
    );
}
