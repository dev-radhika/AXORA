export class ApiError extends Error {
  constructor({ status, code, message, details = undefined, requestId = null }) {
    super(message || 'Request failed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'INTERNAL_ERROR';
    this.details = details;
    this.requestId = requestId;
  }
}

export function getApiBase() {
  const configured = import.meta.env?.VITE_API_URL;
  if (configured && typeof configured === 'string') {
    return `${configured.replace(/\/+$/, '')}/api/v1`;
  }
  return '/api/v1';
}

let inMemoryAccessToken = null;
let refreshHandler = null;

export function setAccessToken(token) {
  inMemoryAccessToken = token || null;
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function registerRefreshHandler(handler) {
  refreshHandler = typeof handler === 'function' ? handler : null;
}

async function performFetch(path, options) {
  const {
    method = 'GET',
    body,
    headers = {},
    credentials = 'include',
    signal,
    csrf = false,
    skipAuthHeader = false,
  } = options;

  const finalHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    finalHeaders['Content-Type'] = 'application/json';
  }

  if (csrf) {
    finalHeaders['X-Requested-With'] = 'axora';
  }

  if (!skipAuthHeader && inMemoryAccessToken && !finalHeaders.Authorization) {
    finalHeaders.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let response;
  try {
    response = await fetch(`${getApiBase()}${normalizedPath}`, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials,
      signal,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Could not reach the server. Check your connection and try again.',
    });
  }

  const headerRequestId = response.headers.get('X-Request-Id');

  if (response.status === 204) {
    return { data: null, meta: {} };
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errObj = payload?.error || {};
    throw new ApiError({
      status: response.status,
      code: errObj.code || (response.status === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR'),
      message: errObj.message || 'Something went wrong. Please try again.',
      details: errObj.details,
      requestId: errObj.requestId || headerRequestId || null,
    });
  }

  return payload;
}

export async function apiRequest(path, options = {}) {
  try {
    return await performFetch(path, options);
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status === 401 &&
      err.code === 'TOKEN_EXPIRED' &&
      !options._retried &&
      !options.skipRefresh &&
      typeof refreshHandler === 'function'
    ) {
      const refreshed = await refreshHandler();
      if (refreshed) {
        return performFetch(path, { ...options, _retried: true });
      }
    }
    throw err;
  }
}

export const apiClient = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, body, options) => apiRequest(path, { ...options, method: 'DELETE', body }),
};
