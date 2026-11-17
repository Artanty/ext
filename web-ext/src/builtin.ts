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

export const BUILTIN_REMOTES: BuiltinRemote[] = [
    {
        id: 'version-display',
        name: 'Version',
        sourceUrl: `${FEAT_ORIGIN}/version-display/v5/sdui/envelope.json`,
        netAllowlist: [{ urlPrefix: `${FEAT_ORIGIN}/`, methods: ['GET'] }],
        variables: { version: TAG_VERSION, project: 'ext', namespace: 'web-ext' },
        mount: 'footer',
    },
];
