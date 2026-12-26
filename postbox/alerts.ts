/**
 * Alerts to her phone, by Web Push (RFC 8030 and 8292).
 * They carry no words at all, only a nudge, so Apple and Google learn nothing about the client.
 * The app decides what the alert says.
 */
import type { Store } from './postbox.ts';

export interface AlertSettings {
  /** This postbox's own signing key, as a JWK. Proves to Apple and Google who is sending. */
  key: { x: string; y: string; d: string };
  /** A web address the push services can use to find out who runs this. */
  site: string;
  send?: typeof fetch;
}

// Only the real push services, so the postbox can't be made to call anywhere else.
const SERVICES = [
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
  /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)*notify\.windows\.com$/,
];

export function isAlertAddress(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && url.port === '' && !url.username && SERVICES.some((s) => s.test(url.hostname));
  } catch {
    return false;
  }
}

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decode = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
const encodeJson = (value: unknown) => encode(new TextEncoder().encode(JSON.stringify(value)));

/** The public half, which each device needs before it can ask for alerts. */
export const alertsKey = ({ key }: AlertSettings) => encode(new Uint8Array([4, ...decode(key.x), ...decode(key.y)]));

async function sign(settings: AlertSettings, address: string, now: Date): Promise<string> {
  const { x, y, d } = settings.key;
  const curve = { name: 'ECDSA', namedCurve: 'P-256' };
  const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, curve, false, ['sign']);
  const claims = { aud: new URL(address).origin, exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: settings.site };
  const text = `${encodeJson({ typ: 'JWT', alg: 'ES256' })}.${encodeJson(claims)}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(text));
  return `${text}.${encode(new Uint8Array(signature))}`;
}

export async function sendAlerts(store: Store, shopId: string, settings: AlertSettings, now: Date): Promise<void> {
  const send = settings.send ?? fetch;
  const devices = await store.all('SELECT address FROM alerts WHERE shop_id = ?', shopId);
  await Promise.allSettled(
    devices.map(async ({ address }) => {
      const response = await send(address, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: {
          authorization: `vapid t=${await sign(settings, address, now)}, k=${alertsKey(settings)}`,
          ttl: '86400',
          urgency: 'high',
        },
      });
      // The device has gone: app deleted, or alerts switched off in its settings.
      if (response.status === 404 || response.status === 410) {
        await store.run('DELETE FROM alerts WHERE address = ?', address);
      } else if (!response.ok) {
        console.error('alert refused', new URL(address).hostname, response.status);
      }
    })
  );
}
