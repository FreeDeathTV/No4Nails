// Runs the postbox on Cloudflare Workers with a D1 database. See README.md.
import { clearOld, handle, type Store } from './postbox.ts';

interface Env {
  DB: { prepare(sql: string): { bind(...values: unknown[]): { all(): Promise<any>; run(): Promise<any> } } };
  SETUP_CODE?: string;
  /** Alerts are off unless both are set. */
  ALERTS_KEY?: string;
  SITE?: string;
}
interface Context {
  waitUntil(work: Promise<unknown>): void;
}

const storeFor = (env: Env): Store => ({
  all: async (sql, ...values) => (await env.DB.prepare(sql).bind(...values).all()).results,
  run: async (sql, ...values) => (await env.DB.prepare(sql).bind(...values).run()).meta.changes,
});

const worker = {
  fetch(request: Request, env: Env, context: Context): Promise<Response> {
    return handle(request, {
      store: storeFor(env),
      visitor: request.headers.get('cf-connecting-ip') ?? '',
      setupCode: env.SETUP_CODE,
      alerts: env.ALERTS_KEY && env.SITE ? { key: JSON.parse(env.ALERTS_KEY), site: env.SITE } : undefined,
      later: (work) => context.waitUntil(work),
    });
  },
  // Once a day (see wrangler.toml).
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await clearOld(storeFor(env));
  },
};

export default worker;
