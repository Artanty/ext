import type { DivkitInstance } from '@divkitframework/divkit/client';
import type { RemoteDescriptor } from '@web-ext/contracts';
import { BUILTIN_REMOTES } from './builtin';
import { mountCard, setCardData } from './divk/mount';
import { installFetchBridge, mountRemote, unmountRemote } from './net/fetch-bridge';
import { applyVariableOverrides, loadEnvelope, loadRegistry, loadRuntimeEnvelope } from './registry';
import { TAG_VERSION } from './version';
import './shell.css';

const DEV_POLL_MS = 1000;

/**
 * Side-panel shell: remote nav + mounted DivKit card, host TAG_VERSION label,
 * and builtin runtime-sourced remotes (version-display badge in the footer).
 * Add `?dev=1` to the page URL to poll the bundled envelopes and
 * hot-swap the card when `npm run dev` rebuilds them.
 */
export function initShell(root: HTMLElement): void {
    installFetchBridge();

    const nav = root.querySelector<HTMLElement>('[data-remote-nav]');
    const cardHost = root.querySelector<HTMLElement>('[data-card-host]');
    if (!nav || !cardHost) {
        throw new Error('shell: missing [data-remote-nav] or [data-card-host]');
    }

    let current: DivkitInstance | null = null;
    let active: RemoteDescriptor | null = null;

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
                current?.$destroy();
                current = null;
                cardHost.replaceChildren();
                current = mountCard(cardHost, envelope.card, {
                    id: remote.id,
                    onError: (e) => console.error(`[divkit:${remote.id}]`, e),
                });
            })
            .catch((e: unknown) => showError(`Failed to load remote "${remote.id}": ${String(e)}`));
    };

    // Builtin footer remotes (e.g. version-display): fetched at runtime,
    // cached for offline, with host-injected variables.
    const mountBuiltins = () => {
        for (const builtin of BUILTIN_REMOTES) {
            if (builtin.mount !== 'footer') continue;
            const host = root.querySelector<HTMLElement>('[data-version-host]');
            if (!host) continue;
            mountRemote(builtin.id);
            loadRuntimeEnvelope(builtin)
                .then((envelope) => {
                    host.replaceChildren();
                    mountCard(
                        host,
                        applyVariableOverrides(envelope, builtin.variables).card,
                        {
                            id: builtin.id,
                            onError: (e) => console.error(`[divkit:${builtin.id}]`, e),
                        }
                    );
                })
                .catch((e: unknown) => {
                    host.replaceChildren();
                    const box = document.createElement('div');
                    box.className = 'version-footer-error';
                    box.textContent = `⚠ ${String(e instanceof Error ? e.message : e)}`;
                    host.append(box);
                });
        }
    };

    void (async () => {
        const label = document.createElement('span');
        label.className = 'shell-version';
        label.textContent = TAG_VERSION;
        root.querySelector('.shell-header')?.append(label);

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
                        .then((envelope) => {
                            current?.$destroy();
                            cardHost.replaceChildren();
                            current = mountCard(
                                cardHost,
                                applyVariableOverrides(envelope, builtin.variables).card,
                                { id: builtin.id, onError: (e) => console.error(`[divkit:${builtin.id}]`, e) }
                            );
                        })
                        .catch((e: unknown) => showError(String(e)));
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
