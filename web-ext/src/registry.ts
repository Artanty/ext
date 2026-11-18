import type { RegistryFile, RemoteEnvelope } from '@web-ext/contracts';
import { validateEnvelope } from '@web-ext/contracts/validate';
import type { BuiltinRemote } from './builtin';

export async function loadJson<T>(path: string): Promise<T> {
    const res = await fetch(chrome.runtime.getURL(path), { cache: 'no-store' });
    if (!res.ok) {
        throw new Error(`failed to load ${path}: HTTP ${res.status}`);
    }
    return (await res.json()) as T;
}

export function loadRegistry(): Promise<RegistryFile> {
    return loadJson<RegistryFile>('remotes/registry.json');
}

export function loadEnvelope(path: string): Promise<RemoteEnvelope> {
    return loadJson<RemoteEnvelope>(path);
}

const cacheKey = (id: string) => `envelope:${id}`;

export interface RuntimeEnvelopeResult {
    envelope: RemoteEnvelope;
    /** true when the source fetch failed and the cached copy is being served */
    fromCache: boolean;
    /** the source failure behind a fromCache result */
    error?: string;
}

/** blackholed hosts never refuse — cap the source fetch so failures surface in the error row
 *  (the net bridge's patched fetch can't be aborted, so this is a race; the orphaned
 *  relay round-trip is harmless) */
const FETCH_TIMEOUT_MS = 30_000;

/**
 * Load a builtin remote's envelope from its runtime sourceUrl (through the
 * service-worker relay) and cache the last good copy; on failure fall back
 * to the cache — reporting the fallback via fromCache/error so the shell can
 * surface it instead of silently showing stale data. The envelope is
 * validated before caching and rendering.
 */
export async function loadRuntimeEnvelope(remote: BuiltinRemote): Promise<RuntimeEnvelopeResult> {
    const accept = (data: unknown, origin: string): RemoteEnvelope => {
        const { ok, errors, envelope } = validateEnvelope(data);
        if (!ok || !envelope) {
            throw new Error(`invalid envelope from ${origin}: ${errors.join('; ')}`);
        }
        return envelope;
    };

    try {
        const res = (await Promise.race([
            fetch(remote.sourceUrl, { cache: 'no-store' }),
            new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error(`timeout after ${FETCH_TIMEOUT_MS / 1000}s`)), FETCH_TIMEOUT_MS)
            ),
        ])) as Response;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const envelope = accept(await res.json(), remote.sourceUrl);
        await chrome.storage.local.set({ [cacheKey(remote.id)]: envelope });
        return { envelope, fromCache: false };
    } catch (e) {
        const error = String(e instanceof Error ? e.message : e);
        const cached = (await chrome.storage.local.get(cacheKey(remote.id)))[cacheKey(remote.id)];
        if (cached) return { envelope: accept(cached, `cache:${remote.id}`), fromCache: true, error };
        throw new Error(`runtime remote "${remote.id}" unreachable (${error}) and no cached envelope`);
    }
}

/**
 * Merge host-provided values into the envelope's card variables, coercing to
 * each variable's declared type. Unmatched overrides are ignored (the card
 * controls its own variable set).
 */
export function applyVariableOverrides(
    envelope: RemoteEnvelope,
    overrides: Record<string, string | number | boolean> | undefined
): RemoteEnvelope {
    if (!overrides || !envelope.card.variables) return envelope;
    const variables = envelope.card.variables.map((raw) => {
        const variable = raw as { name?: string; type?: string; value?: unknown };
        if (variable.name === undefined || !(variable.name in overrides)) return raw;
        const value = overrides[variable.name];
        switch (variable.type) {
            case 'integer':
            case 'number':
                variable.value = Number(value);
                break;
            case 'boolean':
                variable.value = Boolean(value);
                break;
            default:
                variable.value = String(value);
        }
        return variable;
    });
    return { ...envelope, card: { ...envelope.card, variables } };
}
