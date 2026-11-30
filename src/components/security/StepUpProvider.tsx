import { useEffect, useState, type ReactNode } from "react";
import { Alert, Button, Field, Input, Modal, PasswordInput, Select } from "@/components/ui";
import {
  registerVerification,
  securityRequest,
  type VerificationRequest,
} from "@/lib/security-client";
import { supabase } from "@/lib/supabase";

export function StepUpProvider({ children }: { children: ReactNode }) {
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [method, setMethod] = useState("password");
  const authenticatorOnly = requests.some((request) => request.authenticatorOnly);
  const verificationMethod = authenticatorOnly ? "mfa" : method;
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hasAuthenticator, setHasAuthenticator] = useState(false);
  useEffect(() => {
    registerVerification((request) => setRequests((existing) => [...existing, request]));
    return () => registerVerification(null);
  }, []);
  // Only offer the authenticator option when the account has a verified authenticator.
  useEffect(() => {
    if (requests.length === 0) return;
    void supabase.auth.mfa.listFactors().then(({ data }) => {
      const has = !!data?.totp?.some((f) => f.status === "verified");
      setHasAuthenticator(has);
      if (!has) {
        setMethod("password");
        setValue("");
      }
    });
  }, [requests.length > 0]);
  const close = () => {
    requests.forEach((r) => r.reject(new Error("Verification cancelled.")));
    setRequests([]);
    setValue("");
    setError(null);
  };
  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      await securityRequest(
        "step-up",
        verificationMethod === "password" ? { password: value } : { code: value },
      );
      requests.forEach((r) => r.resolve());
      setRequests([]);
      setValue("");
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      setError(
        `${error instanceof Error ? error.message : "Verification unsuccessful. Please try again."}${/^HTTP_[1-5]\d{2}$/.test(code) ? ` (${code})` : ""}`,
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {children}
      <Modal
        stayOpenOnOutside
        open={requests.length > 0}
        onClose={close}
        title="Verify your identity"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void verify();
          }}
        >
          <p className="text-sm text-ink-muted">
            Confirm your identity before continuing with this sensitive action.
          </p>
          {error && <Alert kind="error">{error}</Alert>}
          <Field label="Verification method">
            <Select
              value={verificationMethod}
              disabled={authenticatorOnly}
              onChange={(e) => {
                setMethod(e.target.value);
                setValue("");
              }}
              options={
                authenticatorOnly
                  ? [["mfa", "Authenticator code"]]
                  : hasAuthenticator
                    ? [
                        ["password", "Password"],
                        ["mfa", "Authenticator code"],
                      ]
                    : [["password", "Password"]]
              }
            />
          </Field>
          <Field
            label={
              verificationMethod === "password" ? "Current password" : "6-digit authenticator code"
            }
          >
            {verificationMethod === "password" ? (
              <PasswordInput
                required
                autoComplete="current-password"
                maxLength={128}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            ) : (
              <Input
                required
                type="text"
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </Field>
          <div className="flex gap-2">
            <Button
              type="submit"
              loading={busy}
              disabled={!value}
              hint={
                verificationMethod === "password"
                  ? "Enter your current password"
                  : "Enter your 6-digit code"
              }
            >
              Verify and continue
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={close}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
