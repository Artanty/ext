// Build: shared/ lane (for browser importmap), remotes (bare external imports),
// and host shell — all into dist/.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webHost = path.resolve(root, '..');
const dist = path.join(webHost, 'dist');
const SHARED_DIR = 'shared';

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, SHARED_DIR), { recursive: true });

const pkgVersion = (name) =>
  JSON.parse(execSync(`node -e "console.log(JSON.stringify(require('${name}/package.json').version))"`, { cwd: webHost })).replace(/"/g, '');

// --- shared lane ------------------------------------------------------------
const sharedDefs = [
  { name: 'react', entry: 'react/index.js', file: 'react.js' },
  {
    name: 'react-dom-client',
    stdin: {
      contents: "const r = require('react-dom/client'); export default r; export const createRoot = r.createRoot; export const hydrateRoot = r.hydrateRoot;",
      resolveDir: path.join(webHost, 'node_modules'),
      loader: 'js',
    },
    file: 'react-dom-client.js',
    externalReact: './react.js',
  },
];

for (const def of sharedDefs) {
  await build({
    ...(def.stdin ? { stdin: def.stdin } : { entryPoints: [path.join(webHost, 'node_modules', def.entry)] }),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    outfile: path.join(dist, SHARED_DIR, def.file),
    plugins: def.externalReact ? [{
      name: 'shared-internal-react',
      setup(b) {
        b.onResolve({ filter: /^react$/ }, () => ({ path: def.externalReact, external: true }));
      },
    }] : [],
    logLevel: 'info',
  });

  if (def.externalReact) {
    const file = path.join(dist, SHARED_DIR, def.file);
    const code = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(
      file,
      `import * as __shared_react_ns from ${JSON.stringify(def.externalReact)};\n` +
      `const __shared_react = __shared_react_ns.default ?? __shared_react_ns;\n` +
      `const require = (s) => { if (s === ${JSON.stringify(def.externalReact)}) return __shared_react; throw new Error("unexpected require: " + s); };\n` +
      code,
    );
  }
}

const sharedManifest = {
  react: { version: pkgVersion('react'), file: `${SHARED_DIR}/react.js` },
  'react-dom/client': { version: pkgVersion('react-dom'), file: `${SHARED_DIR}/react-dom-client.js` },
};
fs.writeFileSync(path.join(dist, SHARED_DIR, 'manifest.json'), JSON.stringify(sharedManifest, null, 2));

// --- remotes ----------------------------------------------------------------
// Bare specifiers ('react', 'react-dom/client') stay external and are resolved
// at runtime by the browser's <script type="importmap">.
const REMOTES = [
  { id: 'react-notes', src: 'remotes-dev/react-notes/src/index.jsx' },
  { id: 'react-counter', src: 'remotes-dev/react-counter/src/index.jsx' },
  { id: 'ng-placeholder', src: 'remotes-dev/ng-placeholder/src/index.js' },
  { id: 'lang', src: 'remotes-dev/lang/src/index.jsx', shared: true },
  // source of truth: server/disc/web/src — synced here by a disc-repo git hook
  { id: 'disc', src: 'remotes-dev/disc/src/index.jsx', shared: true },
];

for (const r of REMOTES) {
  await build({
    entryPoints: [path.join(webHost, r.src)],
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    jsx: 'transform',
    outdir: path.join(dist, 'remotes', r.id),
    external: ['react', 'react-dom/client'],
    logLevel: 'info',
  });

  const shared = (r.shared || r.id.startsWith('react-'))
    ? { react: `^${sharedManifest.react.version}`, 'react-dom/client': `^${sharedManifest['react-dom/client'].version}` }
    : {};
  fs.writeFileSync(path.join(dist, 'remotes', r.id, 'remoteEntry.json'), JSON.stringify({
    name: r.id,
    exposes: { '.': './index.js' },
    shared,
  }, null, 2));
}

// --- host -------------------------------------------------------------------
await build({
  entryPoints: [path.join(webHost, 'src/shell.js')],
  bundle: true,
  format: 'esm',
  outfile: path.join(dist, 'shell.js'),
  logLevel: 'info',
});

// --- static -----------------------------------------------------------------
fs.cpSync(path.join(webHost, 'public'), dist, { recursive: true });

console.log('build ok ->', dist);
