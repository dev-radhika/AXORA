import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { NotificationRow } from '../../components/NotificationRow.jsx';
import { LoadingState } from '../../components/Skeleton.jsx';
import { useToast } from '../../components/toastContext.js';
import { apiClient } from '../../lib/apiClient.js';

/**
 * Notifications screen (/notifications) per design.md §11.16.
 * Supports cursor loading, marking one read on open, and Mark all as read.
 */
export function NotificationsPage({ onUnreadChange: onUnreadChangeProp }) {
  const outletCtx = useOutletContext();
  const onUnreadChange = onUnreadChangeProp || outletCtx?.onUnreadChange;
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.get('/notifications?limit=20');
        if (!active) return;
        setItems(res.data || []);
        setNextCursor(res.meta?.nextCursor || null);
        const count = res.meta?.unreadCount ?? 0;
        setUnreadCount(count);
        onUnreadChange?.(count);
      } catch (err) {
        if (!active) return;
        setError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      active = false;
    };
  }, [reloadTick, onUnreadChange]);

  async function handleLoadOlder() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await apiClient.get(`/notifications?cursor=${nextCursor}&limit=20`);
      setItems((prev) => [...prev, ...(res.data || [])]);
      setNextCursor(res.meta?.nextCursor || null);
      if (typeof res.meta?.unreadCount === 'number') {
        setUnreadCount(res.meta.unreadCount);
        onUnreadChange?.(res.meta.unreadCount);
      }
    } catch (err) {
      showToast({ message: err.message || 'Could not load older notifications.', variant: 'error' });
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await apiClient.post('/notifications/read-all');
      const now = new Date().toISOString();
      setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
      setUnreadCount(0);
      onUnreadChange?.(0);
      showToast({ message: 'All notifications marked as read', variant: 'success' });
    } catch (err) {
      showToast({ message: err.message || 'Could not update notifications.', variant: 'error' });
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleOpen(notification, destination) {
    if (!notification.readAt) {
      try {
        await apiClient.post(`/notifications/${notification.id}/read`);
        const nextCount = Math.max(0, unreadCount - 1);
        setUnreadCount(nextCount);
        onUnreadChange?.(nextCount);
        setItems((prev) =>
          prev.map((item) =>
            item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
          )
        );
      } catch {
        // Navigate even if read-update fails transiently
      }
    }
    if (destination) {
      navigate(destination);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="axora-h1 text-ink m-0">Notifications</h1>
          <p className="axora-small text-muted m-0">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={markingAll}
            onClick={handleMarkAllRead}
          >
            Mark all as read
          </Button>
        )}
      </div>

      {loading ? (
        <LoadingState count={4} />
      ) : error ? (
        <ErrorState
          message={error.message || "We couldn't load notifications."}
          requestId={error.requestId}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      ) : items.length === 0 ? (
        <EmptyState
          heading="No notifications yet"
          description="Updates about join requests, invitations, and your projects will appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <NotificationRow key={item.id} notification={item} onOpen={handleOpen} />
          ))}

          {nextCursor && (
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={loadingMore}
                onClick={handleLoadOlder}
              >
                Load older
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
