// A service that is still starting answers this way; about 20 seconds of patience.
// With remote storage the API has needed 9 seconds, spent checking and connecting to Cloudflare.
const retryDelaysMs = [250, 500, 1000, 2000, 4000, 4000, 4000, 4000];
const retryStatuses = [500, 502, 503, 504];

/**
 * `fetch` that waits and asks again while the service is unavailable.
 * Only for requests that are safe to repeat: never one that creates, changes or deletes.
 */
export async function fetchWithStartupRetry(
  url: string,
  init: RequestInit,
  isAbandoned: () => boolean = () => false
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const delay = retryDelaysMs[attempt];
    const isLast = () => delay === undefined || isAbandoned();
    try {
      const response = await fetch(url, init);
      if (!retryStatuses.includes(response.status) || isLast()) return response;
    } catch (error) {
      if (isLast()) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
