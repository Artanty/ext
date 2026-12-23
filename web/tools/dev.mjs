// Dev server for web-host: builds + watches src/, public/, remotes-dev/,
// and serves dist/ over HTTP.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webHost = path.resolve(root, '..');
const dist = path.join(webHost, 'dist');

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

let building = false;
let pendingBuild = false;

function runBuild() {
  if (building) {
    pendingBuild = true;
    return Promise.resolve();
  }
  building = true;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(root, 'build.mjs')], {
      cwd: webHost,
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      building = false;
      if (code !== 0) console.error(`[web-host] build failed (exit ${code})`);
      if (pendingBuild) {
        pendingBuild = false;
        runBuild().then(resolve);
      } else {
        resolve();
      }
    });
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.resolve(dist, rel);
  if (!filePath.startsWith(dist + path.sep) && filePath !== dist) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
});

await runBuild();

let timer = null;
for (const dir of ['src', 'public', 'remotes-dev']) {
  const full = path.join(webHost, dir);
  if (!fs.existsSync(full)) continue;
  fs.watch(full, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`[web-host] changed ${dir}/${filename} -> rebuilding…`);
      runBuild();
    }, 100);
  });
}

server.listen(PORT, HOST, () => {
  console.log(`[web-host] running at http://${HOST}:${PORT}`);
});
