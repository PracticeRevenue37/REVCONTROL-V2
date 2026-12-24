// Build that produced a report narrative. vite.config.ts defines __APP_BUILD__ (git commit, "-dirty" when tracked
// files differ, "unknown" without git). Tests run without the define, so the value is "unknown" there.
declare const __APP_BUILD__: string | undefined;
export const BUILD_ID: string = typeof __APP_BUILD__ === "string" && __APP_BUILD__ ? __APP_BUILD__ : "unknown";

/** Code version of the narrative rules (denial counts, AI checks, template). Lovable builds have no git, so BUILD_ID
 *  reads "unknown" there; a stored narrative is reused only when this value matches. Bump it with any narrative change. */
export const NARRATIVE_CODE = "0211-1";
