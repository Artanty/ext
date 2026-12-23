import './feat-bus.js';
import { installBusBridge } from './bus-bridge.js';
import { loadRemote, REMOTES } from './registry.js';
import { TAG_VERSION } from './version.js';

installBusBridge('side-panel');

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
  setStatus(`loading ${remoteId}…`);
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.remote === remoteId));
  try {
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

// host speaks the bus too — a smoke request any remote can serve
window.featBus.serve('host/ping', () => ({ pong: true, version: TAG_VERSION }));

activate(Object.keys(REMOTES)[0]);
