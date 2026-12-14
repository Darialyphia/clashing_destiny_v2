export const NOTIFICATION_ICON = '/icon/logo-192x192.png';

export const areNotificationsSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

export const canSendNotifications = () =>
  areNotificationsSupported() && Notification.permission === 'granted';

// must be called from a user gesture, browsers ignore the request otherwise
export const requestNotificationPermission = async () => {
  if (!areNotificationsSupported()) return 'denied' as const;
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
};

/**
 * Shows a system notification that focuses the game when clicked.
 * Goes through the service worker when there is one: some browsers, like Chrome on Android, only allow it there.
 */
export const sendNotification = async (
  title: string,
  options: NotificationOptions = {}
) => {
  if (!canSendNotifications()) return;
  const fullOptions: NotificationOptions = { icon: NOTIFICATION_ICON, ...options };

  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) {
    await registration.showNotification(title, fullOptions);
    return;
  }

  const notification = new Notification(title, fullOptions);
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
};
