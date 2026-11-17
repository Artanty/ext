import type { NetFetchRequest, NetFetchResult } from '@web-ext/contracts';

declare global {
    interface Window {
        __webExtFetchBridge?: boolean;
    }
}

let activeRemoteId = 'unknown';
const mountedRemotes = new Set<string>();

/** Register a remote as mounted on this page; its allowlist joins the request scope. */
export function mountRemote(remoteId: string): void {
    mountedRemotes.add(remoteId);
    activeRemoteId = remoteId;
}

/** Unregister a remote (e.g. the previous producer card when switching). */
export function unmountRemote(remoteId: string): void {
    mountedRemotes.delete(remoteId);
}

/**
 * Route all non-extension fetches through the service worker, which enforces
 * the active remote's netAllowlist. Blocked requests resolve to a synthetic
 * 403 Response so DivKit's on_fail_actions fire instead of crashing the card.
 */
export function installFetchBridge(): void {
    if (window.__webExtFetchBridge) return;
    window.__webExtFetchBridge = true;

    const native = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const req = toRelayRequest(input, init);
        if (!req) {
            return native(input as Parameters<typeof fetch>[0], init);
        }

        let result: NetFetchResult;
        try {
            result = (await chrome.runtime.sendMessage(req)) as NetFetchResult;
        } catch (e) {
            throw new TypeError(`net bridge: service worker unreachable (${String(e)})`);
        }
        if (!result || typeof result.ok !== 'boolean') {
            throw new TypeError('net bridge: malformed service worker response');
        }
        if (!result.ok) {
            throw new TypeError(`net bridge: ${result.error}`);
        }
        return new Response(result.body, { status: result.status, headers: result.headers });
    };
}

function toRelayRequest(input: RequestInfo | URL, init?: RequestInit): NetFetchRequest | null {
    const url =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(location.origin) || url.startsWith('chrome-extension://')) {
        return null;
    }

    const method = (
        init?.method ??
        (typeof input !== 'string' && !(input instanceof URL) ? input.method : 'GET')
    ).toUpperCase();
    const headers: Record<string, string> = {};
    const rawHeaders =
        init?.headers ??
        (typeof input !== 'string' && !(input instanceof URL) ? input.headers : undefined);
    if (rawHeaders) {
        new Headers(rawHeaders).forEach((value, key) => {
            headers[key] = value;
        });
    }
    const body = typeof init?.body === 'string' ? init.body : undefined;

    return {
        type: 'webext/net.fetch',
        remoteId: activeRemoteId,
        scope: [...mountedRemotes],
        url,
        init: { method: method as NetFetchRequest['init']['method'], headers, body },
    };
}
