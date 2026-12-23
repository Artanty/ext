// featBus <-> chrome.runtime relay. featBus rides CustomEvents on `document`,
// which never leave this page context; the bridge re-emits envelopes between
// the side panel and the service worker (and any other extension page) so all
// parts of the system speak the same bus. Remotes never touch chrome.* — they
// just use window.featBus.

const RELAY = 'feat-bus-relay';

export function installBusBridge(context) {
  // Dev website mode (no extension runtime): relay across tabs via BroadcastChannel
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(RELAY);
      document.addEventListener('feat-bus', (e) => {
        const env = e.detail;
        if (!env || env.__relayed) return;
        ch.postMessage({ type: RELAY, context, env });
      });
      ch.addEventListener('message', (ev) => {
        const msg = ev.data;
        if (!msg || msg.type !== RELAY) return;
        document.dispatchEvent(new CustomEvent('feat-bus', { detail: { ...msg.env, __relayed: true } }));
      });
    }
    return;
  }

  // panel -> other contexts
  document.addEventListener('feat-bus', (e) => {
    const env = e.detail;
    if (!env || env.__relayed) return;
    chrome.runtime.sendMessage({ type: RELAY, context, env }).catch(() => {});
  });

  // other contexts -> panel
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== RELAY) return;
    const env = { ...msg.env, __relayed: true };
    document.dispatchEvent(new CustomEvent('feat-bus', { detail: env }));
    sendResponse({ ok: true });
  });
}
