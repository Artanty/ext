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

/**
 * Load a builtin remote's envelope from its runtime sourceUrl (through the
 * service-worker relay) and cache the last good copy; on failure fall back
 * to the cache. The envelope is validated before caching and rendering.
 */
export async function loadRuntimeEnvelope(remote: BuiltinRemote): Promise<RemoteEnvelope> {
    const accept = (data: unknown, origin: string): RemoteEnvelope => {
        const { ok, errors, envelope } = validateEnvelope(data);
        if (!ok || !envelope) {
            throw new Error(`invalid envelope from ${origin}: ${errors.join('; ')}`);
        }
        return envelope;
    };

    try {
        const res = await fetch(remote.sourceUrl, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const envelope = accept(await res.json(), remote.sourceUrl);
        await chrome.storage.local.set({ [cacheKey(remote.id)]: envelope });
        return envelope;
    } catch (e) {
        const cached = (await chrome.storage.local.get(cacheKey(remote.id)))[cacheKey(remote.id)];
        if (cached) return accept(cached, `cache:${remote.id}`);
        throw new Error(`runtime remote "${remote.id}" unreachable (${String(e)}) and no cached envelope`);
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
