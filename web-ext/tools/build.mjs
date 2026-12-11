// Build: host bundle, shared/ lane, remotes — all into dist/.
//
// The shared lane is the singleton mechanism: each shared lib is a standalone
// ESM file at a FIXED dist path; remotes externalize their shared deps to that
// path (rewritten relative to the remote's own output dir), so every importer
// resolves the same chrome-extension:// URL -> one module instance.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const webExt = path.resolve(root, '..');
const dist = path.join(webExt, 'dist');
const SHARED_DIR = 'shared'; // extension-root-relative

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(path.join(dist, 'shared'), { recursive: true });

const pkgVersion = (name) =>
  JSON.parse(execSync(`node -e "console.log(JSON.stringify(require('${name}/package.json').version))"`, { cwd: webExt })).replace(/"/g, '');

// --- shared lane ------------------------------------------------------------
// react-dom's internal require('react') is rewritten to './react.js' so the
// shared lane itself is self-consistent under URL identity.
const sharedDefs = [
  { name: 'react', entry: 'react/index.js', file: 'react.js' },
  {
    name: 'react-dom-client',
    // wrapper entry so esbuild emits real named exports (a bare CJS bundle only
    // gets a default export, and remotes import { createRoot })
    stdin: {
      contents: "const r = require('react-dom/client'); export default r; export const createRoot = r.createRoot; export const hydrateRoot = r.hydrateRoot;",
      resolveDir: path.join(webExt, 'node_modules'),
      loader: 'js',
    },
    file: 'react-dom-client.js',
    externalReact: './react.js',
  },
];

for (const def of sharedDefs) {
  await build({
    ...(def.stdin ? { stdin: def.stdin } : { entryPoints: [path.join(webExt, 'node_modules', def.entry)] }),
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
    // react-dom is CJS: its require("./react.js") stays a runtime __require
    // (no static import), so satisfy it with an ESM shim prepended to the file.
    // This is what keeps react-dom on the SAME react instance as everything else.
    const file = path.join(dist, SHARED_DIR, def.file);
    const code = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file,
      `import * as __shared_react_ns from ${JSON.stringify(def.externalReact)};\n` +
      `const __shared_react = __shared_react_ns.default ?? __shared_react_ns;\n` +
      `const require = (s) => { if (s === ${JSON.stringify(def.externalReact)}) return __shared_react; throw new Error("unexpected require: " + s); };\n` +
      code);
  }
}

// 'react-dom/client' as seen by remotes maps to the react-dom-client build
const sharedManifest = {
  react: { version: pkgVersion('react'), file: `${SHARED_DIR}/react.js` },
  'react-dom/client': { version: pkgVersion('react-dom'), file: `${SHARED_DIR}/react-dom-client.js` },
};
fs.writeFileSync(path.join(dist, SHARED_DIR, 'manifest.json'), JSON.stringify(sharedManifest, null, 2));

// --- remotes ----------------------------------------------------------------
// bare specifier -> fixed relative path into shared/, computed from the remote's
// output dir so all remotes converge on the same packaged URL.
const SHARED_SPECIFIERS = {
  react: `${SHARED_DIR}/react.js`,
  'react-dom/client': `${SHARED_DIR}/react-dom-client.js`,
};

function sharedExternalsPlugin(remoteOutDir) {
  return {
    name: 'shared-externals',
    setup(b) {
      b.onResolve({ filter: /^(react|react-dom\/client)$/ }, (args) => {
        if (args.kind === 'import-statement' || args.kind === 'dynamic-import' || args.kind === 'require-call') {
          const relPath = path.posix.relative(remoteOutDir, SHARED_SPECIFIERS[args.path]);
          return { path: relPath.startsWith('.') ? relPath : './' + relPath, external: true };
        }
      });
    },
  };
}

const REMOTES = [
  { id: 'react-notes', src: 'remotes-dev/react-notes/src/index.jsx', loader: '.jsx' },
  { id: 'react-counter', src: 'remotes-dev/react-counter/src/index.jsx', loader: '.jsx' },
  { id: 'ng-placeholder', src: 'remotes-dev/ng-placeholder/src/index.js' },
  { id: 'lang', src: 'remotes-dev/lang/src/index.jsx', loader: '.jsx', shared: true },
];

for (const r of REMOTES) {
  const outDir = path.posix.join('remotes', r.id);
  await build({
    entryPoints: [path.join(webExt, r.src)],
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'browser',
    jsx: 'transform', // classic: keeps ALL react usage on the shared default export
    outdir: path.join(dist, 'remotes', r.id),
    outExtension: { '.js': '.js' },
    plugins: [sharedExternalsPlugin(outDir)],
    logLevel: 'info',
  });

  // NF-shaped remoteEntry.json — same metadata the @angular-architects /
  // @softarc builders emit; the host reads exposes + shared from it.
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
  entryPoints: [path.join(webExt, 'src/shell.js')],
  bundle: true,
  format: 'esm',
  outfile: path.join(dist, 'sidepanel.js'),
  logLevel: 'info',
});
await build({
  entryPoints: [path.join(webExt, 'src/sw.js')],
  bundle: true,
  format: 'esm',
  outfile: path.join(dist, 'sw.js'),
  logLevel: 'info',
});

// --- static -----------------------------------------------------------------
fs.cpSync(path.join(webExt, 'public'), path.join(dist), { recursive: true });

console.log('build ok ->', dist);
