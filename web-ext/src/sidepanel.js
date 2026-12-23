// Thin MV3 side-panel shell: loads web-host in a full-viewport <iframe> and
// bridges featBus envelopes between the iframe (postMessage) and the extension
// service worker (chrome.runtime).

const RELAY = 'feat-bus-relay';
const HOST_URL = __HOST_URL__;
const HOST_ORIGIN = new URL(HOST_URL).origin;

const frame = document.getElementById('host-frame');
frame.src = HOST_URL;

// iframe -> extension service worker / other extension contexts
window.addEventListener('message', (ev) => {
  if (ev.source !== frame.contentWindow || ev.origin !== HOST_ORIGIN) return;
  const msg = ev.data;
  if (!msg || msg.type !== RELAY || !msg.env) return;
  chrome.runtime.sendMessage({ type: RELAY, context: msg.context || 'web-host', env: msg.env }).catch(() => {});
});

// extension service worker -> iframe
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== RELAY || !msg.env) return;
  if (frame.contentWindow) {
    frame.contentWindow.postMessage({ type: RELAY, env: msg.env }, HOST_ORIGIN);
  }
  sendResponse({ ok: true });
});
