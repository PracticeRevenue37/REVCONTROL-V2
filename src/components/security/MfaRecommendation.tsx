import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Link } from "@/lib/router-compat";
import { Alert } from "@/components/ui";
import { PRACTICE_MFA_SETUP_ENABLED } from "@/lib/auth";
export function MfaRecommendation() {
  if (!PRACTICE_MFA_SETUP_ENABLED) return null;
  return <MfaRecommendationBanner />;
}
function MfaRecommendationBanner() {
  const [recommend, setRecommend] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (live && !error) setRecommend(!data?.totp.some((f) => f.status === "verified"));
    });
    return () => {
      live = false;
    };
  }, []);
  return recommend ? (
    <div className="mb-5 no-print">
      <Alert kind="info">
        Protect your account with an authenticator app.{" "}
        <Link to="/app/settings?tab=security">Set up two-step sign-in</Link>
      </Alert>
    </div>
  ) : null;
}
