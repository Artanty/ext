import type { HttpMethod, NetRule } from './index';

/** True when at least one rule admits this (url, method) pair. Omitted methods default to GET-only. */
export function isNetAllowed(rules: NetRule[] | undefined, url: string, method: string): boolean {
    const m = method.toUpperCase();
    return (rules ?? []).some(
        (rule) =>
            url.startsWith(rule.urlPrefix) &&
            (rule.methods ? (rule.methods as string[]).includes(m) : m === 'GET')
    );
}

/**
 * Union check across the remotes mounted on one page: the request passes when
 * any listed remote's rules admit it. Falls back to the single remoteId.
 */
export function isNetAllowedAny(
    rulesByRemote: ReadonlyMap<string, NetRule[]> | Record<string, NetRule[]>,
    remoteIds: readonly string[],
    url: string,
    method: string
): boolean {
    const lookup: (id: string) => NetRule[] | undefined =
        rulesByRemote instanceof Map
            ? (id) => rulesByRemote.get(id)
            : (id) => (rulesByRemote as Record<string, NetRule[]>)[id];
    return remoteIds.some((id) => isNetAllowed(lookup(id), url, method));
}
