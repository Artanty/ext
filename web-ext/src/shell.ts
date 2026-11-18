import type { DivkitInstance, Theme } from '@divkitframework/divkit/client';
import { createGlobalVariablesController, createVariable } from '@divkitframework/divkit/client';
import type { RemoteDescriptor } from '@web-ext/contracts';
import { BUILTIN_REMOTES } from './builtin';
import { mountCard, setCardData } from './divk/mount';
import { installFetchBridge, mountRemote, unmountRemote } from './net/fetch-bridge';
import { applyVariableOverrides, loadEnvelope, loadRegistry, loadRuntimeEnvelope } from './registry';
import './shell.css';

const DEV_POLL_MS = 1000;
const THEME_STORAGE_KEY = 'theme';

/**
 * Side-panel shell: remote nav + mounted DivKit card, builtin runtime-sourced
 * remotes (theme toggle + version badge in the sticky footer). The theme lives
 * in a shared DivKit global variable, so any mounted card can flip it with a
 * plain `set_variable` action. Add `?dev=1` to the page URL to poll the
 * bundled envelopes and hot-swap the card when `npm run dev` rebuilds them.
 */
export function initShell(root: HTMLElement): void {
    installFetchBridge();

    const nav = root.querySelector<HTMLElement>('[data-remote-nav]');
    const cardHost = root.querySelector<HTMLElement>('[data-card-host]');
    if (!nav || !cardHost) {
        throw new Error('shell: missing [data-remote-nav] or [data-card-host]');
    }

    // Shared theme state: one global DivKit variable + every live card's
    // DivKit theme + the host chrome, all kept in sync.
    const globals = createGlobalVariablesController();
    const themeVariable = createVariable('theme', 'string', 'light');
    globals.setVariable(themeVariable);

    let theme: Theme = 'light';
    const liveInstances = new Set<DivkitInstance>();
    const applyTheme = (next: string): void => {
        if (next !== 'light' && next !== 'dark') return;
        theme = next;
        root.dataset.theme = next;
        for (const instance of liveInstances) instance.setTheme(next);
        void chrome.storage.local.set({ [THEME_STORAGE_KEY]: next });
    };
    themeVariable.subscribe(applyTheme);

    const mountAt = (host: HTMLElement, card: unknown, id: string): DivkitInstance => {
        const instance = mountCard(host, card, {
            id,
            globals,
            theme,
            onError: (e) => console.error(`[divkit:${id}]`, e),
        });
        liveInstances.add(instance);
        return instance;
    };
    const unmount = (instance: DivkitInstance | null): void => {
        if (!instance) return;
        instance.$destroy();
        liveInstances.delete(instance);
    };

    let current: DivkitInstance | null = null;
    let active: RemoteDescriptor | null = null;

    // one warning line per runtime remote that failed to refresh (hidden while empty)
    const sourceErrors = root.querySelector<HTMLElement>('[data-source-errors]');
    const sourceErrorLines = new Map<string, HTMLElement>();
    const setSourceError = (id: string, message: string | null) => {
        if (!sourceErrors) return;
        let line = sourceErrorLines.get(id);
        if (!message) {
            line?.remove();
            sourceErrorLines.delete(id);
        } else {
            if (!line) {
                line = document.createElement('div');
                line.className = 'source-error-line';
                sourceErrors.append(line);
                sourceErrorLines.set(id, line);
            }
            line.textContent = `⚠ ${id}: ${message}`;
        }
        sourceErrors.hidden = sourceErrorLines.size === 0;
    };

    const showError = (message: string) => {
        cardHost.replaceChildren();
        const box = document.createElement('div');
        box.className = 'shell-error';
        box.textContent = message;
        cardHost.append(box);
    };

    const activate = (remote: RemoteDescriptor) => {
        if (active && active.id !== remote.id) unmountRemote(active.id);
        active = remote;
        mountRemote(remote.id);
        loadEnvelope(remote.envelope)
            .then((envelope) => {
                unmount(current);
                current = null;
                cardHost.replaceChildren();
                current = mountAt(cardHost, envelope.card, remote.id);
            })
            .catch((e: unknown) => showError(`Failed to load remote "${remote.id}": ${String(e)}`));
    };

    // Builtin footer remotes (theme-changer left corner, version-display right):
    // fetched at runtime, cached for offline, each in its own footer slot.
    const footerInstances = new Map<string, DivkitInstance>();
    const mountBuiltins = () => {
        for (const builtin of BUILTIN_REMOTES) {
            if (builtin.mount !== 'footer') continue;
            const host = root.querySelector<HTMLElement>(`[data-builtin="${builtin.id}"]`);
            if (!host) continue;
            mountRemote(builtin.id);
            loadRuntimeEnvelope(builtin)
                .then(({ envelope, fromCache, error }) => {
                    setSourceError(
                        builtin.id,
                        fromCache ? `source unreachable (${error}) — showing cached copy` : null
                    );
                    unmount(footerInstances.get(builtin.id) ?? null);
                    footerInstances.delete(builtin.id);
                    host.replaceChildren();
                    footerInstances.set(
                        builtin.id,
                        mountAt(host, applyVariableOverrides(envelope, builtin.variables).card, builtin.id)
                    );
                })
                .catch((e: unknown) => {
                    setSourceError(builtin.id, String(e));
                    unmount(footerInstances.get(builtin.id) ?? null);
                    footerInstances.delete(builtin.id);
                    host.replaceChildren();
                    const box = document.createElement('div');
                    box.className = 'footer-error';
                    box.textContent = `⚠ ${String(e instanceof Error ? e.message : e)}`;
                    host.append(box);
                });
        }
    };

    void (async () => {
        const storedTheme = (await chrome.storage.local.get(THEME_STORAGE_KEY))[THEME_STORAGE_KEY];
        if (storedTheme === 'light' || storedTheme === 'dark') {
            themeVariable.setValue(storedTheme);
        } else {
            root.dataset.theme = theme;
        }

        const registry = await loadRegistry();
        const navRemotes = [
            ...registry.remotes,
            ...BUILTIN_REMOTES.filter((b) => b.mount === 'nav').map<RemoteDescriptor>((b) => ({
                id: b.id,
                name: b.name,
                envelope: '',
            })),
        ];
        for (const remote of navRemotes) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'nav-item';
            btn.dataset.remoteId = remote.id;
            btn.textContent = remote.name;
            btn.addEventListener('click', () => {
                for (const el of nav.querySelectorAll('.nav-item')) {
                    el.classList.toggle('active', el === btn);
                }
                void chrome.storage.local.set({ activeRemote: remote.id });
                const builtin = BUILTIN_REMOTES.find((b) => b.id === remote.id);
                if (builtin) {
                    mountRemote(builtin.id);
                    loadRuntimeEnvelope(builtin)
                        .then(({ envelope, fromCache, error }) => {
                            setSourceError(
                                builtin.id,
                                fromCache ? `source unreachable (${error}) — showing cached copy` : null
                            );
                            unmount(current);
                            current = null;
                            cardHost.replaceChildren();
                            current = mountAt(
                                cardHost,
                                applyVariableOverrides(envelope, builtin.variables).card,
                                builtin.id
                            );
                        })
                        .catch((e: unknown) => {
                            setSourceError(builtin.id, String(e));
                            showError(String(e));
                        });
                } else {
                    activate(remote);
                }
            });
            nav.append(btn);
        }

        const stored = (await chrome.storage.local.get('activeRemote')).activeRemote;
        const initial =
            navRemotes.find((r) => r.id === stored) ?? navRemotes[0] ?? null;
        if (initial && initial.envelope) {
            nav.querySelector(`[data-remote-id="${initial.id}"]`)?.classList.add('active');
            activate(initial);
        }

        mountBuiltins();

        if (new URLSearchParams(location.search).has('dev')) {
            window.setInterval(async () => {
                const remote = active;
                if (!remote || !current || !remote.envelope) return;
                try {
                    const envelope = await loadEnvelope(remote.envelope);
                    setCardData(current, envelope.card);
                } catch {
                    // rebuild in progress; next tick retries
                }
            }, DEV_POLL_MS);
        }
    })().catch((e: unknown) => showError(String(e)));
}
