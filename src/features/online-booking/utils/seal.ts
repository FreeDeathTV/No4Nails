/**
 * Locks a client's details so only the nail tech's device can read them (ADR-029).
 * A fresh key is made for every request (ECDH P-256, HKDF, AES-GCM), so nothing on the way can open it.
 */

export interface ClientDetails {
  name: string;
  phone: string;
  message: string;
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const;
const INFO = new TextEncoder().encode('no4nails booking request v1');

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...Array.from(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

export async function hash(text: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

/** A page's address is the fingerprint of its key, so a swapped key is noticed. */
export const shopIdFor = async (publicKey: string) => (await hash(publicKey)).slice(0, 27);

export const randomCode = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function makeKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  return {
    publicKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: toBase64Url(new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))),
  };
}

async function sharedKey(privateKey: CryptoKey, publicKey: Uint8Array, salt: Uint8Array): Promise<CryptoKey> {
  const other = await crypto.subtle.importKey('raw', publicKey as BufferSource, CURVE, false, []);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, privateKey, 256);
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: INFO },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function seal(details: ClientDetails, publicKey: string): Promise<string> {
  const once = await crypto.subtle.generateKey(CURVE, false, ['deriveBits']);
  const oncePublic = new Uint8Array(await crypto.subtle.exportKey('raw', once.publicKey));
  const key = await sharedKey(once.privateKey, fromBase64Url(publicKey), oncePublic);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // Padded, so the length of the locked text gives nothing away.
  const text = new TextEncoder().encode(JSON.stringify(details).padEnd(1024, ' '));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text));
  return [oncePublic, iv, locked].map(toBase64Url).join('.');
}

/** Returns null if this device's key doesn't open it. */
export async function unseal(sealed: string, privateKey: string): Promise<ClientDetails | null> {
  try {
    const [oncePublic, iv, locked] = sealed.split('.').map(fromBase64Url);
    const own = await crypto.subtle.importKey('pkcs8', fromBase64Url(privateKey) as BufferSource, CURVE, false, ['deriveBits']);
    const key = await sharedKey(own, oncePublic, oncePublic);
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, locked as BufferSource);
    const { name, phone, message } = JSON.parse(new TextDecoder().decode(text));
    return { name: String(name).slice(0, 100), phone: String(phone).slice(0, 40), message: String(message).slice(0, 500) };
  } catch {
    return null;
  }
}
