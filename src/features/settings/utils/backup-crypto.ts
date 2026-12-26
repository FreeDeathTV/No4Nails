/** Locks a backup with a password: AES-GCM, with the key made by PBKDF2. Runs entirely on this device. */

const ITERATIONS = 600_000;

export interface LockedBackup {
  app: 'no4nails';
  locked: 1;
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

export class WrongPasswordError extends Error {
  constructor() {
    super('That password doesn’t open this backup.');
    this.name = 'WrongPasswordError';
  }
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(text);
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function makeKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  // Accented letters can be typed in two ways that look the same, so settle on one.
  const secret = new TextEncoder().encode(password.normalize('NFC'));
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function lockBackup(text: string, password: string): Promise<LockedBackup> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await makeKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return {
    app: 'no4nails',
    locked: 1,
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(data)),
  };
}

export function isLockedBackup(value: unknown): value is LockedBackup {
  return (value as LockedBackup | null)?.app === 'no4nails' && (value as LockedBackup).locked === 1;
}

/** Throws WrongPasswordError if the password is wrong or the file has been altered. */
export async function unlockBackup(backup: LockedBackup, password: string): Promise<string> {
  const key = await makeKey(password, fromBase64(backup.salt), backup.iterations);
  try {
    const iv = fromBase64(backup.iv);
    const text = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, fromBase64(backup.data));
    return new TextDecoder().decode(text);
  } catch {
    throw new WrongPasswordError();
  }
}
