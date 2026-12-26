// Serves the built app on this computer: npm run build && npm run preview
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.txt': 'text/plain', '.woff2': 'font/woff2',
};
const port = Number(process.env.PORT ?? 3000);

createServer((req, res) => {
  const url = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  let path = join('out', url);
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
  if (url.includes('..') || !existsSync(path)) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  createReadStream(path).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
