export type NotificationPermissionState = NotificationPermission | 'unsupported';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
let flashIntervalId: number | null = null;
let baseTitleCache: string | null = null;

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    void registerNotificationServiceWorker();
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function stopTabTitleAlert(): void {
  if (typeof document === 'undefined') return;
  if (flashIntervalId !== null) {
    window.clearInterval(flashIntervalId);
    flashIntervalId = null;
  }
  if (baseTitleCache !== null) {
    document.title = baseTitleCache;
    baseTitleCache = null;
  }
}

export function startTabTitleAlert(alertTitle: string): void {
  if (typeof document === 'undefined' || !document.hidden) return;
  if (baseTitleCache === null) {
    baseTitleCache = document.title;
  }
  if (flashIntervalId !== null) {
    window.clearInterval(flashIntervalId);
  }
  let showAlert = true;
  document.title = alertTitle;
  flashIntervalId = window.setInterval(() => {
    if (!document.hidden) {
      stopTabTitleAlert();
      return;
    }
    showAlert = !showAlert;
    document.title = showAlert ? alertTitle : (baseTitleCache || 'RestroDesk');
  }, 1200);
}

export async function triggerCustomerBackgroundAlert(params: {
  title: string;
  body: string;
  tag: string;
  url?: string;
}): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    navigator.vibrate?.([220, 100, 220]);
  } catch {
    // Ignore vibration errors
  }

  if (typeof document !== 'undefined' && document.hidden) {
    startTabTitleAlert(`🔔 ${params.title}`);
  }

  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  const targetUrl = params.url || window.location.href;
  const options: NotificationOptions = {
    body: params.body,
    icon: '/assets/aistudio/RestroDesk-Logo_0b5f5a7e.png',
    badge: '/assets/aistudio/RestroDesk-Logo_0b5f5a7e.png',
    tag: params.tag,
    requireInteraction: true,
    data: { url: targetUrl },
  };

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(params.title, options);
      return;
    }
  } catch {
    // Fallback to direct Window Notification
  }

  try {
    const n = new Notification(params.title, options);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus restriction
      }
      n.close();
    };
  } catch {
    // Ignore Notification errors
  }
}
