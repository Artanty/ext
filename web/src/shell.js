import { installExtBridge } from './ext-bridge.js';
import { loadRemote, REMOTES } from './registry.js';
import { TAG_VERSION } from './version.js';

installExtBridge('web-host');


const nav = document.getElementById('nav');
const host = document.getElementById('card-host');
const status = document.getElementById('status');
const versionEl = document.getElementById('version');


versionEl.textContent = TAG_VERSION;

function setStatus(text, isError = false) {
  status.textContent = text || '';
  status.classList.toggle('error', isError);
}

async function activate(remoteId) {
  host.innerHTML = '';
  host.classList.remove('iframe-card');
  setStatus(`loading ${remoteId}…`);
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.remote === remoteId));
  try {
    const reg = REMOTES[remoteId];
    if (reg && reg.url) {
      // full-page prod deployment: mount as iframe, no federation involved.
      // iframe-card class drops outer padding/scroll — the page scrolls itself.
      host.classList.add('iframe-card');
      const frameEl = document.createElement('iframe');
      frameEl.src = reg.url;
      frameEl.title = remoteId;
      host.appendChild(frameEl);
      setStatus('');
      return;
    }
    const mod = await loadRemote(remoteId);
    const mountEl = document.createElement('div');
    mountEl.dataset.remote = remoteId;
    host.appendChild(mountEl);
    await mod.mount(mountEl);
    setStatus('');
  } catch (err) {
    setStatus(String((err && err.message) || err), true);
  }
}

for (const remoteId of Object.keys(REMOTES)) {
  const btn = document.createElement('button');
  btn.textContent = remoteId;
  btn.dataset.remote = remoteId;
  btn.addEventListener('click', () => activate(remoteId));
  nav.appendChild(btn);
}

if (window.featBus) {
  window.featBus.serve('host/ping', () => ({ pong: true, version: TAG_VERSION }));
}

activate(Object.keys(REMOTES)[0]);
