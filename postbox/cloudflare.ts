// Runs the postbox on Cloudflare Workers with a D1 database. See README.md.
import { handle, type Store } from './postbox.ts';

interface Env {
  DB: { prepare(sql: string): { bind(...values: unknown[]): { all(): Promise<any>; run(): Promise<any> } } };
  SETUP_CODE?: string;
}

const worker = {
  fetch(request: Request, env: Env): Promise<Response> {
    const store: Store = {
      all: async (sql, ...values) => (await env.DB.prepare(sql).bind(...values).all()).results,
      run: async (sql, ...values) => (await env.DB.prepare(sql).bind(...values).run()).meta.changes,
    };
    return handle(request, {
      store,
      visitor: request.headers.get('cf-connecting-ip') ?? '',
      setupCode: env.SETUP_CODE,
    });
  },
};

export default worker;
