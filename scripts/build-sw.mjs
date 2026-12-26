// Lists every built file so the whole app is saved on the device at install.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const OUT = 'out';
const hash = createHash('sha256');

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : join(dir, e.name)));

const template = readFileSync('scripts/sw-template.js', 'utf8');
hash.update(template);

const files = walk(OUT)
  .map((path) => ({ path, url: '/' + relative(OUT, path).split(sep).join('/') }))
  .filter(({ url }) => url !== '/sw.js' && !url.startsWith('/404'))
  .sort((a, b) => a.url.localeCompare(b.url))
  .map(({ path, url }) => {
    hash.update(url).update(readFileSync(path));
    return url.replace(/index\.html$/, '');
  });

const version = hash.digest('hex').slice(0, 12);
writeFileSync(join(OUT, 'sw.js'), template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
console.log(`Offline support: ${files.length} files, version ${version}`);
