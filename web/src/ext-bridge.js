// featBus <-> parent extension iframe postMessage relay.
// When web-host runs inside web-ext's sidepanel <iframe>, envelopes cross the
// iframe boundary via postMessage so the extension service worker (and future
// chrome.* capabilities) can speak the same featBus.

const RELAY = 'feat-bus-relay';

export function installExtBridge(context = 'web-host') {
  if (window.parent === window) return;

  // iframe -> parent extension
  document.addEventListener('feat-bus', (e) => {
    const env = e.detail;
    if (!env || env.__relayed) return;
    window.parent.postMessage({ type: RELAY, context, env }, '*');
  });

  // parent extension -> iframe
  window.addEventListener('message', (ev) => {
    if (ev.source !== window.parent) return;
    const msg = ev.data;
    if (!msg || msg.type !== RELAY || !msg.env) return;
    document.dispatchEvent(new CustomEvent('feat-bus', { detail: { ...msg.env, __relayed: true } }));
  });
}
