/** PDF capability tickets are credentials, not observable route identifiers. */
export function requestLogPath(url: string) {
  return new URL(url).pathname.replace(/^(\/api\/public\/v1\/pdf\/)[^/]+/, "$1[redacted]");
}
