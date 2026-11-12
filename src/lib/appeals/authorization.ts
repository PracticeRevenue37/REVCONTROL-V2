import { TEMPLATES } from "./letters";

export const AUTHORIZATION_OPTIONS = [
  ["", "Choose the statement that applies"],
  ["obtained", "Authorization obtained before service"],
  ["urgent", "Urgent service / retro-authorization"],
  ["neither", "Neither confirmed"],
] as const;

export type AuthorizationBasis = "obtained" | "urgent" | "neither";
export const isAuthorizationBasis = (v: unknown): v is AuthorizationBasis =>
  v === "obtained" || v === "urgent" || v === "neither";

const statements: Record<AuthorizationBasis, string> = {
  obtained:
    "The practice confirms that authorization was obtained before the date of service and that the authorization record accompanies this appeal. We ask that the claim be reprocessed with that authorization on file.",
  urgent:
    "The practice confirms that the service was urgent and that a retro-authorization request accompanies this appeal. We ask that the payer review the request and reconsider the denial.",
  neither:
    "We request reconsideration of the authorization denial. Please advise what authorization information is required to review this claim.",
};

export function authorizationTemplate(basis: AuthorizationBasis) {
  return TEMPLATES.authorization.replace(
    "We request reconsideration of the authorization denial. Please advise what authorization information is required to review this claim.",
    statements[basis],
  );
}

export const ambiguousAuthorization = (text: string) =>
  /authorization was obtained before[\s\S]*?\b(?:or|alternatively)\b[\s\S]*?(?:urgent|retro-authorization)/i.test(
    text,
  );

export const documentReferenceSafeLetter = (text: string) =>
  text
    .replace(/The supporting documents listed below are enclosed\.[ \t]*/gi, "")
    .replace(/\b(?:listed below|referenced above)\b/gi, "supporting this appeal")
    .replace(/Billed: (\{\{CHARGE\}\})[ \t]+Denied:/g, "Billed: $1\nDenied:");
