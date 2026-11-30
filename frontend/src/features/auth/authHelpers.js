const AUTH_REFRESH_LOCK = 'axora_auth_refresh';

/**
 * Coordinates refresh calls across tabs using the Web Locks API when available,
 * so two open tabs refreshing together never race and reuse a rotated token (AC-AUTH-4.4).
 */
export function runWithRefreshLock(fn) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(AUTH_REFRESH_LOCK, () => fn());
  }
  return fn();
}

export function isSafeInternalPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//');
}

export function extractHashToken(hashString) {
  if (!hashString) return '';
  const cleaned = hashString.startsWith('#') ? hashString.slice(1) : hashString;
  const params = new URLSearchParams(cleaned);
  return params.get('token') || '';
}
