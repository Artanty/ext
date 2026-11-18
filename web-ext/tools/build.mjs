/**
 * Build the extension into dist/: bundle the three entry points with esbuild
 * (no eval-friendly sourcemaps, minified in production), then copy public/
 * (manifest, pages, icons, composed remotes) over the output.
 *
 * Config comes from web-ext/.env at BUILD time (see .env.example):
 *   FEAT_ORIGIN — feat service origin for the runtime-fetched version-display
 *   STAT_ORIGIN — stat backend origin for the runtime-fetched stat-mini envelope
 * It is injected into the JS via esbuild define and into manifest.json by
 * replacing the __FEAT_ORIGIN__ token (host_permissions).
 */
import { build } from 'esbuild';
import { cp, rm, readFile, writeFile } from 'node:fs/promises';

const dev = process.argv.includes('--dev');

// --- .env (build-time config) --------------------------------------------
const env = {};
for (const line of (await readFile('.env', 'utf8')).split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^["'](.*)["']$/, '$1');
}
const FEAT_ORIGIN = env.FEAT_ORIGIN ?? 'http://127.0.0.1:5477';
if (!/^https?:\/\//.test(FEAT_ORIGIN)) {
    console.error(`✗ FEAT_ORIGIN must be an http(s) origin, got: ${FEAT_ORIGIN}`);
    process.exit(1);
}
const STAT_ORIGIN = env.STAT_ORIGIN ?? 'https://stat-3lmc.onrender.com';
const STAT_DIRECT = env.STAT_DIRECT === '1' ? '1' : undefined;
if (!/^https?:\/\//.test(STAT_ORIGIN)) {
    console.error(`✗ STAT_ORIGIN must be an http(s) origin, got: ${STAT_ORIGIN}`);
    process.exit(1);
}

await rm('dist', { recursive: true, force: true });

await build({
    entryPoints: {
        background: 'src/background.ts',
        sidepanel: 'src/sidepanel/main.ts',
        options: 'src/options/main.ts',
    },
    outdir: 'dist',
    bundle: true,
    format: 'esm',
    splitting: false,
    minify: !dev,
    sourcemap: false,
    define: {
        'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
        'process.env.FEAT_ORIGIN': JSON.stringify(FEAT_ORIGIN),
        'process.env.STAT_ORIGIN': JSON.stringify(STAT_ORIGIN),
        'process.env.STAT_DIRECT': JSON.stringify(STAT_DIRECT ?? ''),
    },
    logLevel: 'info',
});

await cp('public', 'dist', { recursive: true });

// resolve manifest token with the same origin
const manifest = await readFile('dist/manifest.json', 'utf8');
await writeFile('dist/manifest.json', manifest.replaceAll('__FEAT_ORIGIN__', FEAT_ORIGIN).replaceAll('__STAT_ORIGIN__', STAT_ORIGIN));

console.log(dev ? `built (dev) -> dist (feat: ${FEAT_ORIGIN}, stat: ${STAT_ORIGIN})` : `built -> dist (feat: ${FEAT_ORIGIN}, stat: ${STAT_ORIGIN})`);
