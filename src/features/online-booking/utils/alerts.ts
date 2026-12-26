import { postbox } from '@/features/online-booking/utils/postbox-client';
import { useOnlineBookingStore } from '@/stores/online-booking-store';

// Older iPhones want the key as bytes.
const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

/** This device's side of alerts. The words shown are in scripts/sw-template.js. */

async function subscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker?.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

export const alertsAreOn = async () => Notification.permission === 'granted' && (await subscription()) !== null;

export async function turnAlertsOn(): Promise<void> {
  const { config } = useOnlineBookingStore.getState();
  if (!config) return;
  // Must come first: iPhones only allow the question straight after a tap.
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Not allowed');

  const { key } = await postbox.getAlertsKey();
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) throw new Error('Offline support isn’t ready');
  await (await subscription())?.unsubscribe(); // an old one may belong to a different key
  const made = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
  try {
    await postbox.addAlerts(config.shop_id, config.owner_secret, made.endpoint);
  } catch (error) {
    await made.unsubscribe();
    throw error;
  }
}

/** Stops them on the device even if the postbox can't be told: it forgets dead addresses by itself. */
export async function turnAlertsOff(): Promise<void> {
  const { config } = useOnlineBookingStore.getState();
  const made = await subscription();
  if (!made) return;
  await made.unsubscribe();
  if (config) await postbox.removeAlerts(config.shop_id, config.owner_secret, made.endpoint).catch(() => {});
}
