/**
 * THE POSTBOX (ADR-029)
 * The only part of No4Nails that is online. It holds a price list, free times and locked requests.
 * It has no way to open a request: only the nail tech's own device has the key.
 *
 * Written against the standard Request/Response and plain SQLite, so it can move between hosts.
 */

import { alertsKey, isAlertAddress, sendAlerts, type AlertSettings } from './alerts.ts';

export interface Store {
  all(sql: string, ...values: unknown[]): Promise<any[]>;
  /** Returns how many rows changed. */
  run(sql: string, ...values: unknown[]): Promise<number>;
}

export interface PostboxOptions {
  store: Store;
  /** The visitor's address, used only to stop one person flooding a page. */
  visitor: string;
  /** If set, only someone who knows it can open a new booking page. */
  setupCode?: string;
  now?: Date;
  /** Sends alerts to her phone. Left out, the postbox simply has no alerts. */
  alerts?: AlertSettings;
  /** Finishes work after the answer has gone back, so a client never waits for an alert. */
  later?: (work: Promise<unknown>) => void;
}

export type RequestStatus = 'pending' | 'confirmed' | 'declined' | 'withdrawn' | 'cancel_requested' | 'cancelled';

export interface Menu {
  name: string;
  /** How clients can reach her, for questions and for their privacy rights. */
  contact: string;
  timezone: string;
  /** Tidy-up time after each visit, in minutes. */
  gap: number;
  /** Least warning needed before a visit, in minutes. */
  notice: number;
  treatments: { id: string; name: string; category: string; minutes: number; pence: number }[];
  /** Times with nothing in the diary: [start, end] as ISO dates. Starts fall every 15 minutes. */
  free: [string, string][];
}

export const TABLES = [
  `CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY, public_key TEXT NOT NULL, owner_hash TEXT NOT NULL,
    menu TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY, shop_id TEXT NOT NULL, sealed TEXT NOT NULL, treatments TEXT NOT NULL,
    start_time TEXT NOT NULL, end_time TEXT NOT NULL, link_hash TEXT NOT NULL, status TEXT NOT NULL,
    replaces TEXT, visitor TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS requests_by_shop ON requests (shop_id, start_time)`,
  `CREATE TABLE IF NOT EXISTS alerts (
    address TEXT PRIMARY KEY, shop_id TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (name TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];

const MAX_BODY = 200_000;
const MAX_SEALED = 8_000;
const MAX_WAITING_PER_SHOP = 40;
const MAX_PER_VISITOR_PER_DAY = 6;
const MAX_ALERTS_PER_SHOP = 5;
const KEEP_DAYS = 7;
const MINUTE = 60_000;
const HOLDS_TIME = `('pending', 'confirmed', 'cancel_requested')`;

class Refusal extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function hash(text: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

/** A page's address is the fingerprint of its key, so the postbox can't quietly swap the key. */
export const shopIdFor = async (publicKey: string) => (await hash(publicKey)).slice(0, 27);

function check(condition: unknown, code: string, status = 400): asserts condition {
  if (!condition) throw new Refusal(status, code);
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;
const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isDate = (value: unknown): value is string =>
  isText(value, 30) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value;

function readMenu(value: any): Menu {
  check(value && isText(value.name, 80) && isText(value.timezone, 60), 'bad_menu');
  check(isWhole(value.gap, 0, 240) && isWhole(value.notice, 0, 20_160), 'bad_menu');
  check(Array.isArray(value.treatments) && value.treatments.length <= 200, 'bad_menu');
  check(Array.isArray(value.free) && value.free.length <= 1000, 'bad_menu');
  return {
    name: value.name,
    contact: isText(value.contact, 120) ? value.contact : '',
    timezone: value.timezone,
    gap: value.gap,
    notice: value.notice,
    treatments: value.treatments.map((t: any) => {
      check(isText(t?.id, 64) && isText(t.name, 200) && isText(t.category, 100), 'bad_menu');
      check(isWhole(t.minutes, 1, 1440) && isWhole(t.pence, 0, 1_000_000), 'bad_menu');
      return { id: t.id, name: t.name, category: t.category, minutes: t.minutes, pence: t.pence };
    }),
    free: value.free.map((span: any) => {
      check(Array.isArray(span) && isDate(span[0]) && isDate(span[1]) && span[0] < span[1], 'bad_menu');
      return [span[0], span[1]] as [string, string];
    }),
  };
}

async function readBody(request: Request): Promise<any> {
  const text = await request.text();
  check(text.length <= MAX_BODY, 'too_big', 413);
  try {
    return JSON.parse(text);
  } catch {
    throw new Refusal(400, 'bad_json');
  }
}

export async function handle(request: Request, options: PostboxOptions): Promise<Response> {
  const headers = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, PUT, POST, DELETE',
    'access-control-allow-headers': 'authorization, content-type, x-setup-code',
    'access-control-max-age': '86400',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    return Response.json(await route(request, options), { headers });
  } catch (error) {
    if (error instanceof Refusal) return Response.json({ error: error.code }, { status: error.status, headers });
    console.error('postbox', (error as Error).message);
    return Response.json({ error: 'failed' }, { status: 500, headers });
  }
}

/** Clears requests a week after the visit. Runs daily, whether or not her app is ever opened again. */
export const clearOld = (store: Store, now = new Date()) =>
  store.run('DELETE FROM requests WHERE end_time < ?', new Date(now.getTime() - KEEP_DAYS * 24 * 60 * MINUTE).toISOString());

async function route(request: Request, options: PostboxOptions): Promise<unknown> {
  const { store, visitor, setupCode, now = new Date(), alerts, later = () => {} } = options;
  const path = new URL(request.url).pathname.split('/').filter(Boolean);
  const at = now.toISOString();
  const secret = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');

  if (path[0] === 'alerts-key' && path.length === 1 && request.method === 'GET') {
    check(alerts, 'not_found', 404);
    return { key: alertsKey(alerts) };
  }
  check(path[0] === 'shops' && isText(path[1], 40) && path.length <= 4, 'not_found', 404);
  const shopId = path[1];
  const [shop] = await store.all('SELECT * FROM shops WHERE id = ?', shopId);
  const mustBeOwner = async () =>
    check(shop && secret && (await hash(secret)) === shop.owner_hash, shop ? 'not_owner' : 'not_found', shop ? 403 : 404);

  // --- The nail tech's page
  if (path.length === 2) {
    if (request.method === 'GET') {
      check(shop, 'not_found', 404);
      const taken = await store.all(
        `SELECT start_time, end_time FROM requests WHERE shop_id = ? AND status IN ${HOLDS_TIME} AND end_time > ?`,
        shopId,
        at
      );
      return {
        publicKey: shop.public_key,
        ...JSON.parse(shop.menu),
        taken: taken.map((r) => [r.start_time, r.end_time]),
      };
    }
    if (request.method === 'PUT') {
      const body = await readBody(request);
      const menu = JSON.stringify(readMenu(body.menu));
      if (shop) {
        await mustBeOwner();
        await store.run('UPDATE shops SET menu = ?, updated_at = ? WHERE id = ?', menu, at, shopId);
      } else {
        check(!setupCode || request.headers.get('x-setup-code') === setupCode, 'setup_code', 403);
        check(isText(secret, 100) && secret.length >= 32 && isText(body.publicKey, 1000), 'bad_key');
        check((await shopIdFor(body.publicKey)) === shopId, 'bad_key');
        await store.run(
          'INSERT INTO shops (id, public_key, owner_hash, menu, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          shopId,
          body.publicKey,
          await hash(secret),
          menu,
          at,
          at
        );
      }
      return { ok: true };
    }
    if (request.method === 'DELETE') {
      await mustBeOwner();
      await store.run('DELETE FROM requests WHERE shop_id = ?', shopId);
      await store.run('DELETE FROM alerts WHERE shop_id = ?', shopId);
      await store.run('DELETE FROM shops WHERE id = ?', shopId);
      return { ok: true };
    }
  }

  // --- Which of her devices to alert
  if (path[2] === 'alerts' && path.length === 3) {
    await mustBeOwner();
    const { address } = await readBody(request);
    check(isText(address, 1000) && isAlertAddress(address), 'bad_request');
    if (request.method === 'PUT') {
      await store.run(
        `INSERT INTO alerts (address, shop_id, created_at) VALUES (?, ?, ?)
         ON CONFLICT (address) DO UPDATE SET shop_id = excluded.shop_id, created_at = excluded.created_at`,
        address, shopId, at
      );
      await store.run(
        `DELETE FROM alerts WHERE shop_id = ? AND address NOT IN
           (SELECT address FROM alerts WHERE shop_id = ? ORDER BY created_at DESC LIMIT ${MAX_ALERTS_PER_SHOP})`,
        shopId, shopId
      );
      return { ok: true };
    }
    if (request.method === 'DELETE') {
      await store.run('DELETE FROM alerts WHERE address = ? AND shop_id = ?', address, shopId);
      return { ok: true };
    }
  }

  const alertHer = () => alerts && later(sendAlerts(store, shopId, alerts, now));
  check(path[2] === 'requests', 'not_found', 404);
  check(shop, 'not_found', 404);

  if (path.length === 3) {
    // --- She collects her requests
    if (request.method === 'GET') {
      await mustBeOwner();
      const rows = await store.all(
        `SELECT id, sealed, treatments, start_time, status, replaces, created_at FROM requests
         WHERE shop_id = ? AND status IN ${HOLDS_TIME} ORDER BY created_at`,
        shopId
      );
      return { requests: rows.map((r) => ({ ...r, treatments: JSON.parse(r.treatments) })) };
    }

    // --- A client asks for a time
    if (request.method === 'POST') {
      const body = await readBody(request);
      const menu: Menu = JSON.parse(shop.menu);
      check(isText(body.id, 64) && body.id.length >= 16 && isText(body.linkHash, 64), 'bad_request');
      check(Array.isArray(body.treatments) && body.treatments.length > 0 && body.treatments.length <= 10, 'bad_request');
      const chosen = [...new Set(body.treatments)].map((id) => menu.treatments.find((t) => t.id === id));
      check(chosen.every(Boolean), 'treatment_gone', 409);

      // Moving a visit reuses the details already sent, which nobody here can read.
      let sealed = body.sealed;
      if (body.replaces) {
        const [old] = await store.all('SELECT * FROM requests WHERE id = ? AND shop_id = ?', body.replaces, shopId);
        check(old && secret && (await hash(secret)) === old.link_hash, 'not_found', 404);
        check(old.status === 'confirmed', 'not_now', 409);
        sealed = old.sealed;
      }
      check(isText(sealed, MAX_SEALED), 'bad_request');

      check(isDate(body.start), 'bad_request');
      const start = Date.parse(body.start);
      const end = start + (chosen.reduce((sum, t) => sum + t!.minutes, 0) + menu.gap) * MINUTE;
      const fits = menu.free.some(([from, to]) => {
        const first = Date.parse(from);
        return start >= first && end <= Date.parse(to) && (start - first) % (15 * MINUTE) === 0;
      });
      check(fits && start >= now.getTime() + menu.notice * MINUTE, 'time_gone', 409);

      const who = await visitorCode(store, visitor, shopId, at);
      const [{ waiting }] = await store.all(
        `SELECT COUNT(*) AS waiting FROM requests WHERE shop_id = ? AND status = 'pending'`,
        shopId
      );
      const [{ today }] = await store.all('SELECT COUNT(*) AS today FROM requests WHERE visitor = ?', who);
      check(waiting < MAX_WAITING_PER_SHOP && today < MAX_PER_VISITOR_PER_DAY, 'too_many', 429);

      // One statement, so two clients asking at the same moment can't both hold the time.
      const endsAt = new Date(end).toISOString();
      const added = await store.run(
        `INSERT INTO requests
           (id, shop_id, sealed, treatments, start_time, end_time, link_hash, status, replaces, visitor, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM requests WHERE shop_id = ? AND status IN ${HOLDS_TIME}
                           AND start_time < ? AND end_time > ?)
           AND NOT EXISTS (SELECT 1 FROM requests WHERE id = ?)`,
        body.id, shopId, sealed, JSON.stringify(chosen.map((t) => t!.id)), body.start, endsAt, body.linkHash,
        body.replaces ?? null, who, at,
        shopId, endsAt, body.start,
        body.id
      );
      check(added === 1, 'time_gone', 409);
      alertHer();
      return { ok: true };
    }
  }

  if (path.length === 4) {
    const [found] = await store.all('SELECT * FROM requests WHERE id = ? AND shop_id = ?', path[3], shopId);
    const secretHash = secret ? await hash(secret) : '';
    const isClient = Boolean(found) && secretHash === found.link_hash;
    const isOwner = secretHash === shop.owner_hash;
    check(found && (isClient || isOwner), 'not_found', 404);

    if (request.method === 'GET') {
      return { status: found.status, start: found.start_time, treatments: JSON.parse(found.treatments) };
    }
    if (request.method === 'DELETE' && isOwner) {
      await store.run('DELETE FROM requests WHERE id = ?', found.id);
      return { ok: true };
    }
    if (request.method === 'POST') {
      const { status, start } = await readBody(request);
      // She has moved the visit in her diary. Her diary has already checked the new time.
      if (isOwner && start !== undefined) {
        check(isDate(start), 'bad_request');
        check(found.status === 'confirmed' || found.status === 'cancel_requested', 'not_now', 409);
        const length = Date.parse(found.end_time) - Date.parse(found.start_time);
        const end = new Date(Date.parse(start) + length).toISOString();
        await store.run('UPDATE requests SET start_time = ?, end_time = ? WHERE id = ?', start, end, found.id);
        return { ok: true };
      }
      const allowed: Partial<Record<RequestStatus, RequestStatus[]>> = isOwner
        ? {
            pending: ['confirmed', 'declined', 'cancelled'],
            confirmed: ['cancelled'],
            cancel_requested: ['cancelled', 'confirmed'],
          }
        : { pending: ['withdrawn'], confirmed: ['cancel_requested'] };
      if (status === found.status) return { ok: true };
      check(allowed[found.status as RequestStatus]?.includes(status), 'not_now', 409);
      const changed = await store.run(
        'UPDATE requests SET status = ? WHERE id = ? AND status = ?',
        status,
        found.id,
        found.status
      );
      check(changed === 1, 'not_now', 409);
      if (status === 'cancel_requested') alertHer();
      return { ok: true };
    }
  }
  throw new Refusal(404, 'not_found');
}

/** A code that changes daily and can't be turned back into an address without this postbox's own secret. */
async function visitorCode(store: Store, visitor: string, shopId: string, at: string): Promise<string> {
  await store.run(
    `INSERT INTO meta (name, value) VALUES ('salt', ?) ON CONFLICT (name) DO NOTHING`,
    toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
  );
  const [{ value }] = await store.all(`SELECT value FROM meta WHERE name = 'salt'`);
  return hash([value, visitor, shopId, at.slice(0, 10)].join('|'));
}
