import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, RefreshCw } from 'lucide-react';
import { listNotifications, markNotificationRead } from '../services/api';

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsPanel({ exchangeRef, refreshKey = 0 }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listNotifications(exchangeRef);
      setNotifications(data.notifications || []);
      setUnreadCount(Number(data.unreadCount || 0));
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [exchangeRef]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, refreshKey]);

  const handleMarkRead = async (notificationId) => {
    setMarkingId(notificationId);
    setError('');
    try {
      const res = await markNotificationRead(notificationId);
      setNotifications((prev) =>
        prev.map((item) =>
          item.notificationId === notificationId ? { ...item, ...res.notification, read: true } : item
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err.message || 'Could not update notification.');
    } finally {
      setMarkingId('');
    }
  };

  return (
    <div className="card" style={{ marginTop: 22 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          marginBottom: 14,
        }}
      >
        <h2
          style={{
            fontSize: '1.16rem',
            color: 'var(--deep-green)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Bell size={18} style={{ color: 'var(--gold)' }} />
          Private Notifications
          {unreadCount > 0 && <span className="badge badge-gold">{unreadCount} unread</span>}
        </h2>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={loadNotifications}
          disabled={loading}
          aria-label="Refresh notifications"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 12 }}>
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          No notifications yet. Draw updates, budget changes, and dropout alerts will appear privately here.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map((notif) => (
            <div
              key={notif.notificationId}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 12,
                background: notif.read ? 'var(--warm-cream)' : 'rgba(229, 184, 92, 0.14)',
                border: notif.read
                  ? '1px solid var(--border-subtle)'
                  : '1px solid rgba(229, 184, 92, 0.45)',
              }}
            >
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontWeight: notif.read ? 600 : 700,
                    fontSize: '0.92rem',
                    color: 'var(--deep-green)',
                    marginBottom: 2,
                  }}
                >
                  {notif.title}
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                  {notif.message}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  {formatRelativeTime(notif.createdAt)}
                </div>
              </div>

              {!notif.read ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={markingId === notif.notificationId}
                  onClick={() => handleMarkRead(notif.notificationId)}
                >
                  <Check size={14} />
                  {markingId === notif.notificationId ? 'Saving...' : 'Mark read'}
                </button>
              ) : (
                <span className="badge badge-neutral">Read</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
