// Dev-only website host: serves the exact same dist/ shell & remotes as a
// plain local website (no Chrome extension reload loop), rebuilds on edits,
// and proxies /translator/* to the deployed prod lang backend.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webExt = path.resolve(root, '..');
const dist = path.join(webExt, 'dist');

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || '127.0.0.1';
const LANG_BACK_URL = process.env.LANG_BACK_URL || 'https://info-for-garvell-d118e.containers.snapdeploy.app';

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
      cwd: webExt,
      stdio: 'inherit',
    });
    child.on('exit', (code) => {
      building = false;
      if (code !== 0) console.error(`[dev-web] build failed (exit ${code})`);
      if (pendingBuild) {
        pendingBuild = false;
        runBuild().then(resolve);
      } else {
        resolve();
      }
    });
  });
}

function proxyToLangBack(req, res) {
  const target = new URL(req.url, LANG_BACK_URL);
  const client = target.protocol === 'https:' ? https : http;
  const proxyReq = client.request(
    target,
    {
      method: req.method,
      headers: { ...req.headers, host: target.host },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );
  proxyReq.on('error', (err) => {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ status: 'error', message: `proxy error (${LANG_BACK_URL}): ${err.message}` }));
  });
  req.pipe(proxyReq);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/translator/')) {
    proxyToLangBack(req, res);
    return;
  }

  const rel = urlPath === '/' || urlPath === '/index.html' ? 'sidepanel.html' : urlPath.replace(/^\/+/, '');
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

// Watch source dirs and rebuild on change
let timer = null;
for (const dir of ['src', 'public', 'remotes-dev']) {
  const full = path.join(webExt, dir);
  if (!fs.existsSync(full)) continue;
  fs.watch(full, { recursive: true }, (_event, filename) => {
    if (!filename) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`[dev-web] changed ${dir}/${filename} -> rebuilding…`);
      runBuild();
    }, 100);
  });
}

server.listen(PORT, HOST, () => {
  console.log(`[dev-web] host running at http://${HOST}:${PORT} (proxy /translator/* -> ${LANG_BACK_URL})`);
});
