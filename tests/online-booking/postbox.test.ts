import { beforeEach, expect, it } from 'vitest';
import { openStore } from '../../postbox/node-store';
import { clearOld, handle, hash, shopIdFor, type Store } from '../../postbox/postbox';

const NOW = new Date('2027-01-04T09:00:00.000Z');
const owner = 'o'.repeat(43);
const publicKey = '{"kty":"EC","made":"up"}';
let store: Store;
let shop: string;

const menu = {
  name: 'The Nail Room', timezone: 'Europe/London', gap: 15, notice: 60,
  treatments: [
    { id: 'gel', name: 'Gel', category: 'Gel', minutes: 45, pence: 2300 },
    { id: 'art', name: 'Art', category: 'Art', minutes: 30, pence: 800 },
  ],
  free: [['2027-01-04T09:00:00.000Z', '2027-01-04T12:00:00.000Z']],
};

async function call(method: string, path: string, body?: unknown, secret?: string, extra: Record<string, unknown> = {}) {
  const response = await handle(
    new Request(`http://x${path}`, {
      method,
      headers: secret ? { authorization: `Bearer ${secret}` } : {},
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { store, visitor: '1.2.3.4', now: NOW, ...extra }
  );
  return { status: response.status, ...(await response.json()) };
}
const ask = async (id: string, start: string, more: object = {}, extra = {}) =>
  call('POST', `/shops/${shop}/requests`,
    { id: id.padEnd(16, '-'), linkHash: await hash(`link-${id}`), treatments: ['gel'], sealed: 'locked', start: `2027-01-04T${start}:00.000Z`, ...more },
    undefined, extra);

beforeEach(async () => {
  store = openStore();
  shop = await shopIdFor(publicKey);
  expect(await call('PUT', `/shops/${shop}`, { publicKey, menu }, owner)).toMatchObject({ ok: true });
});

it('keeps strangers out of a page and its requests', async () => {
  await ask('a', '10:00');
  expect((await call('PUT', `/shops/${shop}`, { publicKey, menu }, 'x'.repeat(43))).status).toBe(403);
  expect((await call('GET', `/shops/${shop}/requests`)).status).toBe(403);
  expect((await call('DELETE', `/shops/${shop}`, undefined, 'link-a')).status).toBe(403);
  const id = 'a'.padEnd(16, '-');
  expect((await call('GET', `/shops/${shop}/requests/${id}`)).status).toBe(404);
  expect((await call('GET', `/shops/${shop}/requests/${id}`, undefined, 'link-b')).status).toBe(404);
  expect(await call('GET', `/shops/${shop}/requests/${id}`, undefined, 'link-a')).toMatchObject({ status: 'pending' });
  // Nothing private is in what anyone can see.
  const page = JSON.stringify(await call('GET', `/shops/${shop}`));
  expect(page).not.toMatch(/locked|owner|link/);
});

it('refuses a swapped key, and a new page without the setup code', async () => {
  const other = '{"kty":"EC","made":"different"}';
  expect(await call('PUT', '/shops/not-its-fingerprint', { publicKey: other, menu }, owner)).toMatchObject({ error: 'bad_key' });
  const id = await shopIdFor(other);
  expect(await call('PUT', `/shops/${id}`, { publicKey: other, menu }, owner, { setupCode: 'secret' })).toMatchObject({ error: 'setup_code' });
});

it('only takes times that are free, far enough ahead, on the quarter hour and long enough', async () => {
  for (const start of ['08:45', '09:45', '10:05', '11:15', '12:00']) {
    expect(await ask(`t${start}`, start), start).toMatchObject({ status: 409, error: 'time_gone' });
  }
  expect(await ask('last', '11:00')).toMatchObject({ ok: true });
  expect(await ask('gone', '10:00', { treatments: ['nope'] })).toMatchObject({ error: 'treatment_gone' });
});

it('holds a time for one client, and gives it back when declined', async () => {
  expect(await ask('a', '10:00')).toMatchObject({ ok: true });
  const both = await Promise.all([ask('b', '10:30'), ask('c', '11:00'), ask('d', '11:00')]);
  expect(both[0].status).toBe(409);
  expect([both[1].status, both[2].status].sort()).toEqual([200, 409]); // either may win, never both
  expect((await call('GET', `/shops/${shop}`)).taken).toHaveLength(2);
  await call('POST', `/shops/${shop}/requests/${'a'.padEnd(16, '-')}`, { status: 'declined' }, owner);
  expect(await ask('b', '10:00')).toMatchObject({ ok: true });
});

it('lets each side make only its own changes', async () => {
  await ask('a', '10:00');
  const path = `/shops/${shop}/requests/${'a'.padEnd(16, '-')}`;
  expect(await call('POST', path, { status: 'confirmed' }, 'link-a')).toMatchObject({ error: 'not_now' });
  await call('POST', path, { status: 'confirmed' }, owner);
  expect(await call('POST', path, { status: 'withdrawn' }, 'link-a')).toMatchObject({ error: 'not_now' });
  expect(await call('POST', path, { status: 'cancel_requested' }, 'link-a')).toMatchObject({ ok: true });
  expect(await call('POST', path, { status: 'cancelled' }, owner)).toMatchObject({ ok: true });
});

it('moves a visit using the details already sent, but only for the client who has the link', async () => {
  await ask('a', '10:00');
  const old = 'a'.padEnd(16, '-');
  await call('POST', `/shops/${shop}/requests/${old}`, { status: 'confirmed' }, owner);
  const move = async (secret: string) =>
    call('POST', `/shops/${shop}/requests`, { id: 'moved'.padEnd(16, '-'), linkHash: await hash('new'), treatments: ['gel'], start: '2027-01-04T11:00:00.000Z', replaces: old }, secret);
  expect(await move('link-x')).toMatchObject({ status: 404 });
  expect(await move('link-a')).toMatchObject({ ok: true });
  const { requests } = await call('GET', `/shops/${shop}/requests`, undefined, owner);
  expect(requests.at(-1)).toMatchObject({ replaces: old, sealed: 'locked', status: 'pending' });
});

it('stops one visitor flooding the page, and never stores their address', async () => {
  const free = [['2027-01-05T00:00:00.000Z', '2027-01-06T00:00:00.000Z']];
  await call('PUT', `/shops/${shop}`, { menu: { ...menu, free } }, owner);
  const results = [];
  for (let i = 0; i < 8; i++) results.push((await ask(`f${i}`, '', { start: `2027-01-05T${String(i + 1).padStart(2, '0')}:00:00.000Z` })).status);
  expect(results).toEqual([200, 200, 200, 200, 200, 200, 429, 429]);
  expect((await ask('else', '', { start: '2027-01-05T12:00:00.000Z' }, { visitor: '5.6.7.8' })).status).toBe(200);
  expect(JSON.stringify(await store.all('SELECT * FROM requests'))).not.toContain('1.2.3.4');
});

it('clears out old requests, and everything when the page is switched off', async () => {
  await ask('a', '10:00');
  await clearOld(store, new Date('2027-01-11T09:00:00Z'));
  expect(await store.all('SELECT * FROM requests')).toHaveLength(1);
  await clearOld(store, new Date('2027-01-12T09:00:00Z'));
  expect(await store.all('SELECT * FROM requests')).toEqual([]);
  await ask('b', '10:00');
  await call('PUT', `/shops/${shop}/alerts`, { address: phone }, owner);
  await call('DELETE', `/shops/${shop}`, undefined, owner);
  expect((await call('GET', `/shops/${shop}`)).status).toBe(404);
  expect(await store.all('SELECT * FROM requests')).toEqual([]);
  expect(await store.all('SELECT * FROM alerts')).toEqual([]);
});

it('lets only her move a visit, keeping its length', async () => {
  await ask('a', '10:00');
  const path = `/shops/${shop}/requests/${'a'.padEnd(16, '-')}`;
  const start = '2027-02-01T14:00:00.000Z';
  expect(await call('POST', path, { start }, owner)).toMatchObject({ error: 'not_now' }); // not accepted yet
  await call('POST', path, { status: 'confirmed' }, owner);
  expect((await call('POST', path, { start }, 'link-a')).status).toBe(409);
  expect(await call('POST', path, { start }, owner)).toMatchObject({ ok: true });
  expect(await call('GET', path, undefined, 'link-a')).toMatchObject({ start, status: 'confirmed' });
  expect((await store.all('SELECT end_time FROM requests'))[0].end_time).toBe('2027-02-01T15:00:00.000Z');
});

const phone = 'https://web.push.apple.com/abc123';

it('alerts her phone when a client asks or cancels, properly signed and saying nothing', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const key = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as any;
  const sent: [string, any][] = [];
  const waiting: Promise<unknown>[] = [];
  let answer = 201;
  const send: any = async (url: string, init: any) => (sent.push([url, init]), new Response(null, { status: answer }));
  const extra = { alerts: { key, site: 'https://example.com' }, later: (work: Promise<unknown>) => waiting.push(work) };
  Object.assign(extra.alerts, { send });

  expect((await call('PUT', `/shops/${shop}/alerts`, { address: phone }, 'x'.repeat(43), extra)).status).toBe(403);
  for (const bad of ['https://evil.example/x', 'http://web.push.apple.com/x', 'https://push.apple.com.evil.example/x', 'https://169.254.169.254/']) {
    expect(await call('PUT', `/shops/${shop}/alerts`, { address: bad }, owner, extra), bad).toMatchObject({ error: 'bad_request' });
  }
  expect(await call('PUT', `/shops/${shop}/alerts`, { address: phone }, owner, extra)).toMatchObject({ ok: true });

  await ask('a', '10:00', {}, extra);
  await Promise.all(waiting);
  expect(sent).toHaveLength(1);
  const [url, init] = sent[0];
  expect(url).toBe(phone);
  expect(init.body).toBeUndefined();
  const [, token, publicKey] = init.headers.authorization.match(/^vapid t=(.+), k=(.+)$/);
  expect(publicKey).toBe((await call('GET', '/alerts-key', undefined, undefined, extra)).key);
  const [head, claims, signature] = token.split('.');
  const bytes = (text: string) => Buffer.from(text, 'base64url');
  expect(JSON.parse(bytes(claims).toString())).toMatchObject({ aud: 'https://web.push.apple.com', sub: 'https://example.com' });
  const theirs = await crypto.subtle.importKey('raw', bytes(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, theirs, bytes(signature), Buffer.from(`${head}.${claims}`))).toBe(true);

  // Her own answer doesn't alert her. The client cancelling does. A phone that has gone is forgotten.
  const path = `/shops/${shop}/requests/${'a'.padEnd(16, '-')}`;
  await call('POST', path, { status: 'confirmed' }, owner, extra);
  answer = 410;
  await call('POST', path, { status: 'cancel_requested' }, 'link-a', extra);
  await Promise.all(waiting);
  expect(sent).toHaveLength(2);
  expect(await store.all('SELECT * FROM alerts')).toEqual([]);
});
