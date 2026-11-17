export const ENVELOPE_VERSION = 1 as const;
export const REGISTRY_VERSION = 1 as const;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';

/** One allow rule: requests whose URL starts with `urlPrefix` and method is in `methods` pass. */
export interface NetRule {
    urlPrefix: string;
    /** Omitted defaults to GET-only. */
    methods?: HttpMethod[];
}

/**
 * The `card` value of DivKit's DivJson: `{ templates?, card }`.
 * Kept intentionally loose beyond the fields the host relies on;
 * DivKit itself validates the element tree at render time.
 */
export interface DivCard {
    log_id: string;
    states: unknown[];
    variables?: unknown[];
    variable_triggers?: unknown[];
    timers?: unknown[];
    functions?: unknown[];
}

export interface RemoteEnvelope {
    envelopeVersion: typeof ENVELOPE_VERSION;
    remoteId: string;
    name: string;
    netAllowlist: NetRule[];
    templates?: Record<string, unknown>;
    card: DivCard;
}

export interface RegistryFile {
    registryVersion: typeof REGISTRY_VERSION;
    remotes: RemoteDescriptor[];
}

export interface RemoteDescriptor {
    id: string;
    name: string;
    /** Extension-relative path to the bundled envelope. */
    envelope: string;
}

/** Page -> service worker: perform this fetch on behalf of mounted remotes, enforcing their allowlists. */
export interface NetFetchRequest {
    type: 'webext/net.fetch';
    /** Remote the request is attributed to (error reporting). */
    remoteId: string;
    /**
     * All remotes currently mounted on the requesting page. The request is
     * admitted when ANY of their allowlists matches — remotes on one page
     * share the union of their allowlists.
     */
    scope?: string[];
    url: string;
    init: {
        method: HttpMethod;
        headers: Record<string, string>;
        body?: string;
    };
}

export type NetFetchResult =
    | { ok: true; status: number; headers: Record<string, string>; body: string }
    | { ok: false; error: string };
