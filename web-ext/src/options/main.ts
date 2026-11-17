import type { DivkitInstance } from '@divkitframework/divkit/client';
import { validateEnvelope } from '@web-ext/contracts/validate';
import { mountCard } from '../divk/mount';
import { installFetchBridge, mountRemote } from '../net/fetch-bridge';
import { loadRegistry } from '../registry';
import './options.css';

const DEBOUNCE_MS = 400;

installFetchBridge();
// The inspector has no allowlist entry: all HTTP from inspected cards is blocked.
mountRemote('inspector');

const input = document.querySelector<HTMLTextAreaElement>('#schema-input')!;
const errorsEl = document.querySelector<HTMLUListElement>('#errors')!;
const cardHost = document.querySelector<HTMLElement>('[data-card-host]')!;

let current: DivkitInstance | null = null;

function showErrors(errors: string[]): void {
    errorsEl.replaceChildren(
        ...errors.map((message) => {
            const li = document.createElement('li');
            li.textContent = message;
            return li;
        })
    );
}

function inspect(raw: string): void {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (e) {
        current?.$destroy();
        current = null;
        cardHost.replaceChildren();
        showErrors([`JSON parse error: ${String(e)}`]);
        return;
    }

    const { ok, errors, envelope } = validateEnvelope(parsed);
    if (!ok || !envelope) {
        current?.$destroy();
        current = null;
        cardHost.replaceChildren();
        showErrors(errors.length > 0 ? errors : ['envelope validation failed']);
        return;
    }

    showErrors([]);
    current?.$destroy();
    cardHost.replaceChildren();
    current = mountCard(cardHost, envelope.card, {
        id: `inspector:${envelope.remoteId}`,
        onError: (e) => showErrors([`DivKit render error: ${e instanceof Error ? e.message : String(e)}`]),
    });
}

let timer = 0;
input.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => inspect(input.value), DEBOUNCE_MS);
});

void (async () => {
    const registry = await loadRegistry();
    const first = registry.remotes[0];
    if (first) {
        const res = await fetch(chrome.runtime.getURL(first.envelope), { cache: 'no-store' });
        input.value = JSON.stringify(await res.json(), null, 2);
        inspect(input.value);
    }
})().catch((e: unknown) => showErrors([String(e)]));
