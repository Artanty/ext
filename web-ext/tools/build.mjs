// Build: thin MV3 iframe extension (sidepanel.js + sw.js + public/) into dist/.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webExt = path.resolve(root, '..');
const dist = path.join(webExt, 'dist');
const HOST_URL = process.env.HOST_URL || 'http://127.0.0.1:5173';

// Rebuild in place (no rm): deleting dist makes Chrome drop the unpacked
// extension ("could not load"). esbuild/cpSync overwrite existing files.
fs.mkdirSync(dist, { recursive: true });

await build({
  entryPoints: [path.join(webExt, 'src/sidepanel.js')],
  bundle: true,
  format: 'esm',
  outfile: path.join(dist, 'sidepanel.js'),
  define: { __HOST_URL__: JSON.stringify(HOST_URL) },
  logLevel: 'info',
});

await build({
  entryPoints: [path.join(webExt, 'src/sw.js')],
  bundle: true,
  format: 'esm',
  outfile: path.join(dist, 'sw.js'),
  logLevel: 'info',
});

fs.cpSync(path.join(webExt, 'public'), dist, { recursive: true });

// Sync a copy to ext/web-ext-dist — the owner's Chrome keeps an unpacked
// extension loaded from THERE across restarts (the load from web-ext/dist
// didn't survive). In-place overwrite, never delete.
const extDist = path.join(webExt, '..', 'web-ext-dist');
fs.mkdirSync(extDist, { recursive: true });
fs.cpSync(dist, extDist, { recursive: true });

console.log(`build ok -> ${dist} (HOST_URL=${HOST_URL})`);
console.log(`synced  -> ${extDist}`);
