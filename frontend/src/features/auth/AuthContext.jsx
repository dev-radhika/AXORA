import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiClient,
  registerRefreshHandler,
  setAccessToken,
} from '../../lib/apiClient.js';
import { AuthContext } from './authContext.js';
import { runWithRefreshLock } from './authHelpers.js';

const AUTH_BROADCAST_CHANNEL = 'axora_auth_sync';

export function AuthProvider({ children, skipInitialRefresh = false }) {
  const [user, setUser] = useState(null);
  const [policies, setPolicies] = useState({ termsVersion: '1.0', privacyVersion: '1.0' });
  const [loading, setLoading] = useState(!skipInitialRefresh);
  const inFlightRefreshRef = useRef(null);
  const channelRef = useRef(null);
  const lastBroadcastTokenRef = useRef({ token: null, ts: 0 });

  const clearAuthState = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  const broadcastAuthMessage = useCallback((message) => {
    try {
      channelRef.current?.postMessage(message);
    } catch {
      // BroadcastChannel unavailable
    }
  }, []);

  const reloadUser = useCallback(async () => {
    const res = await apiClient.get('/me');
    if (res?.data) {
      setUser(res.data);
      return res.data;
    }
    return null;
  }, []);

  const setSession = useCallback(
    async ({ accessToken, user: basicUser }) => {
      setAccessToken(accessToken);
      lastBroadcastTokenRef.current = { token: accessToken, ts: Date.now() };
      broadcastAuthMessage({ type: 'TOKEN_REFRESHED', accessToken });
      if (basicUser) {
        setUser((prev) => ({
          ...(prev || {}),
          ...basicUser,
        }));
      }
      try {
        const fullUser = await reloadUser();
        return fullUser;
      } catch {
        return basicUser || null;
      }
    },
    [broadcastAuthMessage, reloadUser]
  );

  const refreshSession = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const refreshStartedAt = Date.now();
    const promise = runWithRefreshLock(async () => {
      // If another tab just refreshed while we waited for the lock, reuse its fresh access token
      if (
        lastBroadcastTokenRef.current.token &&
        lastBroadcastTokenRef.current.ts >= refreshStartedAt - 2000
      ) {
        setAccessToken(lastBroadcastTokenRef.current.token);
        try {
          const full = await apiClient.get('/me', { skipRefresh: true });
          if (full?.data) {
            setUser(full.data);
            return true;
          }
        } catch {
          // Fall through to real refresh
        }
      }

      try {
        const res = await apiClient.post('/auth/refresh', undefined, {
          csrf: true,
          skipAuthHeader: true,
          skipRefresh: true,
        });

        const nextToken = res?.data?.accessToken;
        if (!nextToken) {
          clearAuthState();
          return false;
        }

        setAccessToken(nextToken);
        lastBroadcastTokenRef.current = { token: nextToken, ts: Date.now() };
        broadcastAuthMessage({ type: 'TOKEN_REFRESHED', accessToken: nextToken });

        try {
          const meRes = await apiClient.get('/me', { skipRefresh: true });
          if (meRes?.data) {
            setUser(meRes.data);
          } else if (res?.data?.user) {
            setUser(res.data.user);
          }
        } catch {
          if (res?.data?.user) {
            setUser(res.data.user);
          }
        }

        return true;
      } catch {
        clearAuthState();
        return false;
      }
    }).finally(() => {
      inFlightRefreshRef.current = null;
    });

    inFlightRefreshRef.current = promise;
    return promise;
  }, [broadcastAuthMessage, clearAuthState]);

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout', undefined, {
        csrf: true,
        skipRefresh: true,
      });
    } catch {
      // Clear local state regardless
    } finally {
      clearAuthState();
      broadcastAuthMessage({ type: 'LOGGED_OUT' });
    }
  }, [broadcastAuthMessage, clearAuthState]);

  const logoutAll = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout-all', undefined, {
        skipRefresh: true,
      });
    } finally {
      clearAuthState();
      broadcastAuthMessage({ type: 'LOGGED_OUT' });
    }
  }, [broadcastAuthMessage, clearAuthState]);

  useEffect(() => {
    registerRefreshHandler(refreshSession);
    return () => registerRefreshHandler(null);
  }, [refreshSession]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channelRef.current = channel;

    channel.onmessage = (event) => {
      const msg = event?.data;
      if (msg?.type === 'TOKEN_REFRESHED' && msg.accessToken) {
        lastBroadcastTokenRef.current = { token: msg.accessToken, ts: Date.now() };
        setAccessToken(msg.accessToken);
      } else if (msg?.type === 'LOGGED_OUT') {
        lastBroadcastTokenRef.current = { token: null, ts: 0 };
        clearAuthState();
      }
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [clearAuthState]);

  useEffect(() => {
    let mounted = true;

    apiClient
      .get('/meta', { skipAuthHeader: true, skipRefresh: true })
      .then((res) => {
        if (mounted && res?.data?.policies) {
          setPolicies(res.data.policies);
        }
      })
      .catch(() => {
        // Keep defaults when offline
      });

    if (skipInitialRefresh) {
      return () => {
        mounted = false;
      };
    }

    refreshSession().finally(() => {
      if (mounted) {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, [refreshSession, skipInitialRefresh]);

  const value = useMemo(
    () => ({
      user,
      policies,
      loading,
      isAuthenticated: Boolean(user),
      consentRequired: Boolean(user?.consentRequired),
      setSession,
      refreshSession,
      reloadUser,
      logout,
      logoutAll,
    }),
    [user, policies, loading, setSession, refreshSession, reloadUser, logout, logoutAll]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
