import { isNetAllowedAny } from '@web-ext/contracts/allowlist';
import type { NetFetchRequest, NetFetchResult, NetRule, RemoteEnvelope } from '@web-ext/contracts';
import { BUILTIN_REMOTES } from './builtin';

// Side-panel-only UI: the toolbar action opens the side panel instead of a popup.
// setPanelBehavior only takes effect once this worker has run (Chromium also
// intermittently resets it), so the action.onClicked -> sidePanel.open fallback
// covers the first click after install/browser start.
try {
    void chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true });
} catch (e) {
    console.warn('[sw] setPanelBehavior failed:', e);
}
chrome.action?.onClicked?.addListener?.((tab) => {
    const target = tab.id !== undefined ? { tabId: tab.id } : { windowId: tab.windowId };
    void chrome.sidePanel.open(target).catch((e) =>
        console.warn('[sw] sidePanel.open failed:', e)
    );
});
const rulesByRemote = new Map<string, NetRule[]>();
let rulesLoaded = false;

interface BundledRegistry {
    remotes: { id: string; envelope: string }[];
}

async function loadRules(): Promise<void> {
    const registry: BundledRegistry = await (
        await fetch(chrome.runtime.getURL('remotes/registry.json'))
    ).json();
    for (const remote of registry.remotes) {
        const envelope: RemoteEnvelope = await (
            await fetch(chrome.runtime.getURL(remote.envelope))
        ).json();
        rulesByRemote.set(remote.id, envelope.netAllowlist ?? []);
    }
    for (const builtin of BUILTIN_REMOTES) {
        rulesByRemote.set(builtin.id, builtin.netAllowlist);
    }
    rulesLoaded = true;
    console.log('[sw] rules loaded', JSON.stringify([...rulesByRemote.keys()]));
}

const blocked = (remoteId: string): NetFetchResult => ({
    ok: true,
    status: 403,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ error: `blocked by netAllowlist for remote "${remoteId}"` }),
});

chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
    if (typeof msg !== 'object' || msg === null || (msg as { type?: unknown }).type !== 'webext/net.fetch') {
        return false;
    }
    const req = msg as NetFetchRequest;

    void (async () => {
        if (!rulesLoaded) {
            try {
                await loadRules();
            } catch (e) {
                sendResponse({ ok: false, error: `net bridge: ${String(e)}` } satisfies NetFetchResult);
                return;
            }
        }
        const method = (req.init?.method ?? 'GET').toUpperCase();
        const scope = req.scope?.length ? req.scope : [req.remoteId];
        if (!isNetAllowedAny(rulesByRemote, scope, req.url, method)) {
            console.warn(`[net] blocked remote=${req.remoteId} scope=${scope.join(',')} url=${req.url} method=${method} loaded=${rulesLoaded}`);
            sendResponse(blocked(req.remoteId));
            return;
        }
        try {
            const res = await fetch(req.url, {
                method,
                headers: req.init?.headers,
                body: req.init?.body,
            });
            const headers: Record<string, string> = {};
            res.headers.forEach((value, key) => {
                headers[key] = value;
            });
            const result: NetFetchResult = {
                ok: true,
                status: res.status,
                headers,
                body: await res.text(),
            };
            sendResponse(result);
        } catch (e) {
            sendResponse({ ok: false, error: String(e) } satisfies NetFetchResult);
        }
    })();

    return true; // keep the message channel open for the async sendResponse
});
