/** Only fixed provider codes cross the admin boundary; response bodies are never shown. */
export function aiConnectionMessage(code: string): string {
  const messages: Record<string, string> = {
    OK: 'OK — Claude accepted the connection test.',
    NO_KEY: 'No Anthropic key is set. Add it securely in Project Settings → Secrets.',
    HTTP_401: 'Anthropic rejected the key. Replace it securely in Project Settings → Secrets.',
    HTTP_403: 'Anthropic denied access. Check permissions on the BAA-covered account.',
    HTTP_402: 'Anthropic billing needs attention. Check the account balance and billing settings.',
    HTTP_400: 'Anthropic rejected the test request. Ask for the model request settings to be checked.',
    HTTP_404: 'This Claude model is unavailable to the account. Check model access with Anthropic.',
    HTTP_429: 'Anthropic is limiting requests. Wait before testing again.',
    HTTP_529: 'Anthropic is busy. Wait before testing again.',
    TIMEOUT: 'The connection test timed out. Check Anthropic status before testing again.',
    NETWORK: 'Could not reach Anthropic. Check the connection and Anthropic status.',
  };
  return messages[code] ?? 'Anthropic could not complete the test. Check its service status before testing again.';
}