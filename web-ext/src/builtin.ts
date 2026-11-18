import { TAG_VERSION } from './version';
import type { NetRule } from '@web-ext/contracts';

/**
 * Host-owned remotes fetched at RUNTIME from their sourceUrl (schema is data,
 * so MV3/CWS-legal) and cached for offline fallback. Producer-app remotes from
 * remotes/ stay bundled; these live here because the host controls their
 * origin, allowlist, and injected variables.
 */
export interface BuiltinRemote {
    id: string;
    name: string;
    sourceUrl: string;
    netAllowlist: NetRule[];
    /** Values merged into the envelope's card variables before mounting. */
    variables?: Record<string, string | number | boolean>;
    /** 'footer' mounts in the always-visible footer, 'nav' joins the remote nav. */
    mount: 'footer' | 'nav';
}

export const FEAT_ORIGIN = process.env.FEAT_ORIGIN ?? 'http://127.0.0.1:5477';
export const STAT_ORIGIN = process.env.STAT_ORIGIN ?? 'https://stat-3lmc.onrender.com';

export const BUILTIN_REMOTES: BuiltinRemote[] = [
    {
        id: 'version-display',
        name: 'Version',
        sourceUrl: `${FEAT_ORIGIN}/version-display/v5/sdui/envelope.json`,
        netAllowlist: [{ urlPrefix: `${FEAT_ORIGIN}/`, methods: ['GET'] }],
        variables: { version: TAG_VERSION, project: 'ext', namespace: 'web-ext' },
        mount: 'footer',
    },
    {
        id: 'theme-changer',
        name: 'Theme',
        sourceUrl: `${FEAT_ORIGIN}/theme-changer/v1/sdui/envelope.json`,
        netAllowlist: [{ urlPrefix: `${FEAT_ORIGIN}/`, methods: ['GET'] }],
        mount: 'footer',
    },
    {
        // stat's /mini deploy widget as a server-rendered DivKit card (latest run).
        // Fetched through feat's thru pass-through: this network's direct route to
        // Render is blackholed (chrome.fetch hangs forever), thru is the reliable
        // path — see ext DECISIONS 2026-11-18 request test.
        id: 'stat-mini',
        name: 'Stat',
        sourceUrl: process.env.STAT_DIRECT === '1'
            ? `${STAT_ORIGIN}/mini/envelope.json`
            : `${FEAT_ORIGIN}/thru?target=${encodeURIComponent(`${STAT_ORIGIN}/mini/envelope.json`)}`,
        netAllowlist: [
            { urlPrefix: `${FEAT_ORIGIN}/thru?target=`, methods: ['GET'] },
            ...(process.env.STAT_DIRECT === '1'
                ? [{ urlPrefix: `${STAT_ORIGIN}/`, methods: ['GET' as const] }]
                : []),
        ],
        mount: 'nav',
    },
];
