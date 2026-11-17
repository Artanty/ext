/**
 * Dev mode: watch host sources and remote envelopes, re-running compose + a
 * non-minified build on change. Open any extension page with ?dev=1 and the
 * shell polls the bundled envelopes, hot-swapping the card without reloading
 * the extension.
 */
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';

const WATCHED = ['src', 'public', 'remotes', 'packages/contracts/src'];

const run = (script, args = []) =>
    new Promise((resolve) => {
        const child = spawn(process.execPath, ['--experimental-strip-types', script, ...args], { stdio: 'inherit' });
        child.on('exit', (code) => resolve(code));
    });

let building = false;
let queued = false;

async function rebuild() {
    if (building) {
        queued = true;
        return;
    }
    building = true;
    const t0 = Date.now();
    if ((await run('tools/compose.mjs')) === 0) {
        await run('tools/build.mjs', ['--dev']);
    }
    console.log(`[dev] rebuilt in ${Date.now() - t0}ms`);
    building = false;
    if (queued) {
        queued = false;
        void rebuild();
    }
}

await rebuild();

const timers = new Map();
for (const dir of WATCHED) {
    watch(dir, { recursive: true }, (_event, file) => {
        clearTimeout(timers.get(dir));
        timers.set(dir, setTimeout(() => void rebuild(), 250));
        void file;
    });
}
console.log('[dev] watching for changes…');
