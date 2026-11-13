import { aiFailureCode } from "@/lib/ai-output";

/** Three transport attempts, separate from schema repair; caller owns the total deadline. */
export async function claudeFetch(
  fetcher: typeof fetch,
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  retryTimeout = true,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    signal.throwIfAborted();
    let delay = 0;
    try {
      const response = await fetcher(url, {
        ...init,
        signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      });
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === 2) throw new Error(`HTTP_${response.status}`);
      const retryAfter = response.headers.get("retry-after");
      if (retryAfter) {
        const seconds = Number(retryAfter);
        delay = Number.isFinite(seconds)
          ? Math.max(0, seconds * 1000)
          : Math.max(0, Date.parse(retryAfter) - Date.now());
        if (!Number.isFinite(delay)) delay = 0;
      }
      await response.body?.cancel();
      console.warn(`AI_RETRY:HTTP_${response.status}`);
    } catch (error) {
      const code = aiFailureCode(error);
      if (
        (code === "TIMEOUT" && !retryTimeout) ||
        signal.aborted ||
        attempt === 2 ||
        !["TIMEOUT", "DEPENDENCY_UNAVAILABLE"].includes(code) ||
        !(
          error instanceof TypeError ||
          (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))
        )
      )
        throw error;
      console.warn(`AI_RETRY:${code}`);
    }
    delay = Math.max(delay, 1000 * 2 ** attempt + Math.random() * 500);
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, delay);
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
  }
  throw new Error("DEPENDENCY_UNAVAILABLE");
}
