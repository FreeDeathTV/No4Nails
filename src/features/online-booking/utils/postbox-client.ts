import type { Menu, RequestStatus } from '../../../../postbox/postbox';

export type { Menu, RequestStatus };

/** Set when the app is built. Empty means online booking isn't available in this copy. */
export const POSTBOX_URL = (process.env.NEXT_PUBLIC_POSTBOX_URL ?? '').replace(/\/$/, '');

export class PostboxError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.name = 'PostboxError';
    this.code = code;
  }
}

export interface PublicMenu extends Menu {
  publicKey: string;
  taken: [string, string][];
}

export interface StoredRequest {
  id: string;
  sealed: string;
  treatments: string[];
  start_time: string;
  status: RequestStatus;
  replaces: string | null;
  created_at: string;
}

async function call<T>(
  method: string,
  path: string,
  options: { body?: unknown; secret?: string; setupCode?: string } = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(POSTBOX_URL + path, {
      method,
      headers: {
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.secret ? { authorization: `Bearer ${options.secret}` } : {}),
        ...(options.setupCode ? { 'x-setup-code': options.setupCode } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PostboxError('offline');
  }
  const result = await response.json().catch(() => ({ error: 'failed' }));
  if (!response.ok) throw new PostboxError(result.error ?? 'failed');
  return result as T;
}

export const postbox = {
  getPage: (shop: string) => call<PublicMenu>('GET', `/shops/${shop}`),
  publish: (shop: string, secret: string, publicKey: string, menu: Menu, setupCode?: string) =>
    call('PUT', `/shops/${shop}`, { body: { publicKey, menu }, secret, setupCode }),
  close: (shop: string, secret: string) => call('DELETE', `/shops/${shop}`, { secret }),
  getRequests: (shop: string, secret: string) =>
    call<{ requests: StoredRequest[] }>('GET', `/shops/${shop}/requests`, { secret }),
  ask: (
    shop: string,
    request: { id: string; linkHash: string; treatments: string[]; start: string; sealed?: string; replaces?: string },
    secret?: string
  ) => call('POST', `/shops/${shop}/requests`, { body: request, secret }),
  getRequest: (shop: string, id: string, secret: string) =>
    call<{ status: RequestStatus; start: string; treatments: string[] }>('GET', `/shops/${shop}/requests/${id}`, { secret }),
  setStatus: (shop: string, id: string, secret: string, status: RequestStatus) =>
    call('POST', `/shops/${shop}/requests/${id}`, { body: { status }, secret }),
  move: (shop: string, id: string, secret: string, start: Date) =>
    call('POST', `/shops/${shop}/requests/${id}`, { body: { start: start.toISOString() }, secret }),
  getAlertsKey: () => call<{ key: string }>('GET', '/alerts-key'),
  addAlerts: (shop: string, secret: string, address: string) =>
    call('PUT', `/shops/${shop}/alerts`, { body: { address }, secret }),
  removeAlerts: (shop: string, secret: string, address: string) =>
    call('DELETE', `/shops/${shop}/alerts`, { body: { address }, secret }),
  remove: (shop: string, id: string, secret: string) => call('DELETE', `/shops/${shop}/requests/${id}`, { secret }),
};
