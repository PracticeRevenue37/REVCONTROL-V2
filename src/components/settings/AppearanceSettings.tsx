import { Alert, Card, Checkbox, Field, Select } from "@/components/ui";
import { useTheme } from "@/lib/theme";
export function AppearanceSettings() {
  const { appearance, updateAppearance, saving, error } = useTheme();
  return (
    <Card title="Appearance">
      <div className="space-y-5">
        <Field label="Color theme">
          <Select
            value={appearance.theme}
            onChange={(e) =>
              updateAppearance({ theme: e.target.value as "light" | "dark" | "system" })
            }
            options={[
              ["light", "Light"],
              ["dark", "Dark"],
              ["system", "System"],
            ]}
          />
        </Field>
        <Field label="Density">
          <Select
            value={appearance.density}
            onChange={(e) =>
              updateAppearance({
                density: e.target.value === "compact" ? "compact" : "comfortable",
              })
            }
            options={[
              ["comfortable", "Comfortable"],
              ["compact", "Compact"],
            ]}
          />
        </Field>
        <Checkbox
          label="Reduce motion"
          checked={appearance.reduceMotion}
          onChange={(e) => updateAppearance({ reduceMotion: e.target.checked })}
        />
        <p role="status" className="text-sm text-ink-muted">
          {saving ? "Saving preference…" : "Preferences saved automatically."}
        </p>
        {error && <Alert kind="warning">{error}</Alert>}
      </div>
    </Card>
  );
}
