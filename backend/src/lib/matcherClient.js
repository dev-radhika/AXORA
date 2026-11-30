/**
 * Private HTTP client for the Python Flask matching service.
 * Only sends anonymised matching factors; never sends names, emails or credentials.
 * Implements architecture.md §9: 5 s timeout, one retry on connection failure if time remains.
 */
export function createMatcherClient({
  baseUrl,
  apiKey,
  timeoutMs = 5000,
  fetchImpl = globalThis.fetch,
}) {
  async function attemptRequest(path, options, remainingMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, remainingMs));
    try {
      const response = await fetchImpl(`${baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Matcher-Key': apiKey,
          ...(options.headers || {}),
        },
      });
      if (!response.ok) {
        const err = new Error(`Matcher responded with HTTP ${response.status}`);
        err.status = response.status;
        err.isHttpError = true;
        throw err;
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function request(path, options = {}) {
    const startedAt = Date.now();
    try {
      return await attemptRequest(path, options, timeoutMs);
    } catch (err) {
      // Retry once ONLY on network/connection errors (not HTTP 4xx/5xx or AbortError) if enough time remains
      const elapsed = Date.now() - startedAt;
      const remaining = timeoutMs - elapsed;
      const isTimeout = err?.name === 'AbortError';
      if (!isTimeout && !err?.isHttpError && remaining > 500) {
        return attemptRequest(path, options, remaining);
      }
      throw err;
    }
  }

  return {
    async health() {
      return request('/health', { method: 'GET' });
    },

    async rankCandidates(payload) {
      return request('/v1/rank/candidates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async rankProjects(payload) {
      return request('/v1/rank/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  };
}
