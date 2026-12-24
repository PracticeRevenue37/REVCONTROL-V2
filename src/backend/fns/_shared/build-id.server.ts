// Build that produced a report narrative. vite.config.ts defines __APP_BUILD__ (git commit, "-dirty" when tracked
// files differ, "unknown" without git). Tests run without the define, so the value is "unknown" there.
declare const __APP_BUILD__: string | undefined;
export const BUILD_ID: string = typeof __APP_BUILD__ === "string" && __APP_BUILD__ ? __APP_BUILD__ : "unknown";
