import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui";
import { useTheme } from "@/lib/theme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  return (
    <div role="group" aria-label="Color theme" className={`theme-selector ${className}`}>
      {(
        [
          ["light", Sun, "Light"],
          ["dark", Moon, "Dark"],
          ["system", Monitor, "System"],
        ] as const
      ).map(([value, Icon, label]) => (
        <Button
          key={value}
          type="button"
          variant="ghost"
          onClick={() => setTheme(value)}
          aria-pressed={theme === value}
          aria-label={`${label} theme`}
          title={`${label} theme`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
