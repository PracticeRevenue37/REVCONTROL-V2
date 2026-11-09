export type ThemeChoice = "light" | "dark" | "system";
export type Appearance = {
  theme: ThemeChoice;
  density: "comfortable" | "compact";
  reduceMotion: boolean;
  tours: boolean;
};
export const defaultAppearance: Appearance = {
  theme: "system",
  density: "comfortable",
  reduceMotion: false,
  tours: true,
};
export function normalizeAppearance(value: unknown): Appearance {
  const v = value && typeof value === "object" ? (value as Partial<Appearance>) : {};
  return {
    theme: v.theme === "dark" || v.theme === "light" ? v.theme : "system",
    density: v.density === "compact" ? "compact" : "comfortable",
    reduceMotion: v.reduceMotion === true,
    tours: v.tours !== false,
  };
}
export function resolvedTheme(choice: ThemeChoice, systemDark: boolean): "light" | "dark" {
  return choice === "system" ? (systemDark ? "dark" : "light") : choice;
}
