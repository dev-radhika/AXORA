import { useCallback, useEffect, useState } from 'react';
import { Bell, Menu as MenuIcon, X } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { Banner } from '../components/Banner.jsx';
import { Button } from '../components/Button.jsx';
import { useOptionalAuth } from '../features/auth/authContext.js';
import { apiClient, getAccessToken } from '../lib/apiClient.js';
import { createAxoraSocket } from '../lib/socket.js';
import { BottomNav } from './BottomNav.jsx';
import { Sidebar } from './Sidebar.jsx';

export function AppShell({
  unreadCount: unreadCountProp,
  isAdmin: isAdminProp,
  user: userProp,
  hideBottomNav = false,
  maxWidth = '880px',
  children,
}) {
  const auth = useOptionalAuth();
  const user = userProp !== undefined ? userProp : auth?.user || null;
  const isAdmin = isAdminProp !== undefined ? isAdminProp : user?.role === 'admin';

  const [fetchedUnread, setFetchedUnread] = useState(0);
  const unreadCount = unreadCountProp !== undefined ? unreadCountProp : fetchedUnread;
  const handleUnreadChange = useCallback((nextCount) => {
    if (typeof nextCount === 'number') {
      setFetchedUnread(Math.max(0, nextCount));
    }
  }, []);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    if (unreadCountProp !== undefined || !user?.id) return undefined;
    let active = true;

    async function loadUnread() {
      try {
        const res = await apiClient.get('/notifications?limit=1');
        if (!active) return;
        if (typeof res?.meta?.unreadCount === 'number') {
          setFetchedUnread(res.meta.unreadCount);
        }
      } catch {
        // Non-fatal in shell
      }
    }
    loadUnread();

    const token = getAccessToken();
    if (!token) return () => { active = false; };

    const socket = createAxoraSocket(token);
    socket.on('notification:new', () => {
      if (active) {
        setFetchedUnread((prev) => prev + 1);
      }
    });
    socket.connect();

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [unreadCountProp, user?.id]);

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  async function handleResendVerification() {
    if (!user?.email) return;
    setResending(true);
    setResendMessage('');
    try {
      await apiClient.post(
        '/auth/resend-verification',
        { email: user.email },
        { skipAuthHeader: true, skipRefresh: true }
      );
      setResendMessage('Verification email requested. Check your inbox.');
    } catch (err) {
      setResendMessage(err?.message || 'Could not resend verification email right now.');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen bg-page text-ink flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-surface focus:text-ink focus:px-3 focus:py-2 focus:rounded-[var(--radius-control)] focus:border focus:border-ink"
      >
        Skip to content
      </a>

      {/* Desktop persistent sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen">
        <Sidebar
          unreadCount={unreadCount}
          isAdmin={isAdmin}
          user={user}
          onLogout={auth?.logout}
        />
      </aside>

      {/* Mobile & tablet top bar (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-10 h-14 bg-surface border-b border-line px-4 md:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            className="hidden md:inline-flex items-center justify-center w-10 h-10 rounded-[var(--radius-control)] text-ink hover:bg-subtle cursor-pointer"
          >
            <MenuIcon size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <Link
            to={user ? '/dashboard' : '/'}
            className="axora-wordmark text-[18px] leading-6 no-underline whitespace-nowrap shrink-0"
          >
            AXORA
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/notifications"
            aria-label="Notifications"
            className="relative inline-flex items-center justify-center w-11 h-11 md:w-10 md:h-10 rounded-[var(--radius-control)] text-ink hover:bg-subtle no-underline"
          >
            <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-action text-on-action text-[11px] leading-4 text-center tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* Tablet navigation drawer (768px - 1023px) */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-30 flex">
          <div
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-overlay"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="relative z-30 flex h-full shadow-[var(--shadow-overlay)]"
          >
            <Sidebar
              unreadCount={unreadCount}
              isAdmin={isAdmin}
              user={user}
              onLogout={auth?.logout}
              onNavigate={() => setDrawerOpen(false)}
            />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-2 right-2 inline-flex items-center justify-center w-9 h-9 rounded-[var(--radius-control)] text-ink hover:bg-subtle cursor-pointer"
            >
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Main content */}
      <main
        id="main-content"
        className="flex-1 min-w-0 px-4 md:px-6 lg:px-8 py-6 pb-20 md:pb-8"
      >
        <div className="mx-auto w-full flex flex-col gap-6" style={{ maxWidth }}>
          {isOffline && (
            <Banner variant="warning" heading="You're offline">
              Reconnect to load new data or send updates.
            </Banner>
          )}
          {user && !user.emailVerified && (
            <Banner
              variant="warning"
              heading="Verify your email address"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={resending}
                  onClick={handleResendVerification}
                >
                  Resend verification
                </Button>
              }
            >
              {resendMessage ||
                'You can edit your profile now. Verify your email to create or join projects and appear in recommendations.'}
            </Banner>
          )}
          {children || <Outlet context={{ onUnreadChange: handleUnreadChange }} />}
        </div>
      </main>

      <BottomNav hidden={hideBottomNav} />
    </div>
  );
}
