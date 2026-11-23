import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { ensureStepUp } from "@/lib/security-client";
import { notifySecurityChange } from "@/lib/mfa-client";
import { PASSWORD_MIN_LENGTH, validNewPassword } from "@/lib/security-policy";
import { Alert, Button, Card, Field, PasswordInput } from "@/components/ui";
export function PasswordSettings() {
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validNewPassword(password)) return setError("Use between 12 and 128 characters.");
    if (password !== repeat) return setError("The passwords do not match.");
    setBusy(true);
    try {
      await ensureStepUp();
      const result = await supabase.auth.updateUser({ password });
      if (result.error) throw new Error("PASSWORD_UPDATE_FAILED");
      setPassword("");
      setRepeat("");
      void notifySecurityChange("password_changed").catch(() => null);
      toast.success("Password updated.");
    } catch {
      setError("Password could not be updated. Verify your identity and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Password">
      <form onSubmit={save} className="space-y-4">
        <Field label="New password" hint="At least 12 characters">
          <PasswordInput
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={128}
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            required
          />
        </Field>
        {error && <Alert kind="error">{error}</Alert>}
        <Button type="submit" loading={busy}>
          Change password
        </Button>
      </form>
    </Card>
  );
}
