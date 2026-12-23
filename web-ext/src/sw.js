// service worker: side-panel wiring + the other half of the featBus relay.

const RELAY = 'feat-bus-relay';

chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
});

// relay envelopes between extension contexts (each panel/page installs its own
// half of the bridge; the SW forwards to every context EXCEPT the sender)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== RELAY) return;
  chrome.runtime.sendMessage({ ...msg, env: { ...msg.env, __relayed: true } }).catch(() => {
    // no other listener (sender's own page listener ignores __relayed-marked? no —
    // the sender page ignores envelopes it originated via __relayed check ordering)
  });
  sendResponse({ ok: true });
});
