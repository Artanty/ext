/**
 * Compose step: validate every remotes/<id>/envelope.json with the same
 * CSP-safe validator the extension runtime uses, and bundle it (plus a
 * registry.json) into the host's public folder so the build ships it in the CRX.
 *
 * This repo contains only the host; producer apps drop their envelope files
 * into remotes/ (see the SDUI contract in the know library). An empty remotes/
 * yields a valid extension with an empty registry.
 *
 * Run via node --experimental-strip-types (plain TS, no enums/decorators).
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { validateEnvelope } from '../packages/contracts/src/validate.ts';

const REMOTES_DIR = 'remotes';
const OUT_DIR = 'public/remotes';

await mkdir(OUT_DIR, { recursive: true });

const dirs = existsSync(REMOTES_DIR)
    ? (await readdir(REMOTES_DIR, { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
    : [];

const remotes = [];
for (const name of dirs) {
    const file = `${REMOTES_DIR}/${name}/envelope.json`;
    if (!existsSync(file)) {
        console.warn(`! skip ${name}: no envelope.json`);
        continue;
    }
    const envelope = JSON.parse(await readFile(file, 'utf8'));
    const { ok, errors } = validateEnvelope(envelope);
    if (!ok) {
        console.error(`✗ ${file}\n${errors.map((e) => `  ${e}`).join('\n')}`);
        process.exit(1);
    }
    if (envelope.remoteId !== name) {
        console.error(`✗ ${file}: remoteId "${envelope.remoteId}" must match folder "${name}"`);
        process.exit(1);
    }
    await mkdir(`${OUT_DIR}/${name}`, { recursive: true });
    await writeFile(`${OUT_DIR}/${name}/envelope.json`, JSON.stringify(envelope, null, 2));
    remotes.push({ id: envelope.remoteId, name: envelope.name, envelope: `remotes/${name}/envelope.json` });
    console.log(`✓ ${name} (${envelope.netAllowlist.length} net rule(s))`);
}

await writeFile(`${OUT_DIR}/registry.json`, JSON.stringify({ registryVersion: 1, remotes }, null, 2));
console.log(`registry: ${remotes.length} remote(s) -> ${OUT_DIR}/registry.json`);
