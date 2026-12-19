const NOTIFICATIONS_STORAGE_KEY = 'sss_notifications_v1';

function readNotifications() {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeNotifications(items) {
  localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items));
}

function generateNotificationId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `notif_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `notif_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Seeds a harmless welcome notification for demo accounts if none exist yet.
 * Never stores assignment pairs or recipient IDs.
 */
export function seedDemoNotificationsIfEmpty() {
  const existing = readNotifications();
  if (existing.length > 0) return;

  const nowIso = new Date().toISOString();
  writeNotifications([
    {
      notificationId: 'notif_demo_xmas26',
      userId: 'p_ananya',
      exchangeId: 'XMAS26',
      type: 'EXCHANGE_JOINED',
      title: 'Exchange ready for the draw',
      message: '5 friends are in "College Squad Cross-City Santa". Run the draw when everyone is ready.',
      read: false,
      createdAt: nowIso,
    },
    {
      notificationId: 'notif_demo_demo26',
      userId: 'p_sara',
      exchangeId: 'DEMO26',
      type: 'DRAW_COMPLETED',
      title: 'Your Secret Santa match is ready!',
      message: 'The draw for "Winter Warmth Gift Circle" is complete. Open your private reveal page to view your assigned recipient.',
      read: false,
      createdAt: nowIso,
    },
  ]);
}

/**
 * Creates private local notifications (mock mode only).
 * Never include assignment details or recipient IDs in message text.
 */
export function pushLocalNotifications(recipientIds, { exchangeId, type, title, message }) {
  const uniqueIds = Array.from(new Set(recipientIds)).filter(Boolean);
  if (uniqueIds.length === 0) return;

  const items = readNotifications();
  const nowIso = new Date().toISOString();
  const next = uniqueIds.map((userId) => ({
    notificationId: generateNotificationId(),
    userId,
    exchangeId,
    type,
    title,
    message,
    read: false,
    createdAt: nowIso,
  }));

  writeNotifications([...next, ...items].slice(0, 200));
}

export function listNotificationsLocal(userId, exchangeId) {
  seedDemoNotificationsIfEmpty();
  const notifications = readNotifications()
    .filter(
      (n) =>
        n.userId === userId &&
        (!exchangeId || String(n.exchangeId).toUpperCase() === String(exchangeId).toUpperCase())
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return {
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
  };
}

export function markNotificationReadLocal(userId, notificationId) {
  const items = readNotifications();
  const index = items.findIndex((n) => n.notificationId === notificationId);
  if (index === -1) {
    throw new Error('Notification not found.');
  }
  if (items[index].userId !== userId) {
    throw new Error('You can only update your own notifications.');
  }
  const updated = {
    ...items[index],
    read: true,
    readAt: items[index].readAt || new Date().toISOString(),
  };
  items[index] = updated;
  writeNotifications(items);
  return { notification: updated };
}
