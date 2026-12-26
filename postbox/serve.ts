// Runs the postbox on this computer: npm run postbox
import { createServer } from 'node:http';
import { openStore } from './node-store.ts';
import { handle } from './postbox.ts';

const store = openStore(process.env.POSTBOX_FILE);
// A throwaway key each time: enough to try alerts out, and nothing worth stealing.
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const key = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as { x: string; y: string; d: string };
const alerts = { key, site: 'http://localhost' };
const port = Number(process.env.PORT ?? 4190);

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) return req.destroy();
    chunks.push(chunk);
  }
  const hasBody = req.method !== 'GET' && req.method !== 'OPTIONS';
  const response = await handle(
    new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: hasBody ? Buffer.concat(chunks) : undefined,
    }),
    { store, visitor: req.socket.remoteAddress ?? '', setupCode: process.env.SETUP_CODE, alerts, later: (work) => void work }
  );
  res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
}).listen(port, '127.0.0.1', () => console.log(`Postbox on http://localhost:${port}`));
