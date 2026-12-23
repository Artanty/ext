// Remote registry + Native Federation loader.
// Shared singletons (react, react-dom/client) are resolved natively by the
// browser via <script type="importmap"> in index.html.

export const REMOTES = {
  // 'react-notes': { entry: '/remotes/react-notes/remoteEntry.json' },
  'react-counter': { entry: '/remotes/react-counter/remoteEntry.json' },
  'ng-placeholder': { entry: '/remotes/ng-placeholder/remoteEntry.json' },
  // lang: prod deployment — a standalone Angular SSG page, not a remoteEntry
  // module, so it mounts as an iframe card (see activate() in shell.js).
  'lang': { url: 'https://false-messenger.appwrite.network/' },
  'disc': { entry: '/remotes/disc/remoteEntry.json' },
};

export async function readSharedManifest() {
  const res = await fetch('/shared/manifest.json');
  if (!res.ok) throw new Error('shared/manifest.json missing — run npm run build');
  return res.json();
}

function satisfies(range, version) {
  if (range === '*' || range === version) return true;
  const m = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range);
  if (!m) return false;
  const [rMaj, rMin, rPatch] = m.slice(1).map(Number);
  const [vMaj, vMin, vPatch] = version.split('.').map(Number);
  if (vMaj !== rMaj) return false;
  return (vMin > rMin) || (vMin === rMin && vPatch >= rPatch);
}

export function checkShared(remoteEntry, sharedManifest, remoteId) {
  const required = remoteEntry.shared || {};
  const failures = [];
  for (const [name, range] of Object.entries(required)) {
    const have = sharedManifest[name];
    if (!have) failures.push(`${name}: not packaged (needs ${range})`);
    else if (!satisfies(range, have.version)) failures.push(`${name}: packaged ${have.version}, remote needs ${range}`);
  }
  if (failures.length) throw new Error(`remote "${remoteId}" incompatible with shared/: ${failures.join('; ')}`);
}

export async function loadRemote(remoteId, expose = '.') {
  const reg = REMOTES[remoteId];
  if (!reg) throw new Error(`unknown remote "${remoteId}"`);
  const entryUrl = new URL(reg.entry, window.location.href).href;
  const res = await fetch(entryUrl);
  if (!res.ok) throw new Error(`remote "${remoteId}": ${reg.entry} -> HTTP ${res.status}`);
  const entry = await res.json();

  const exposed = (entry.exposes || {})[expose];
  if (!exposed) throw new Error(`remote "${remoteId}" does not expose "${expose}"`);

  const sharedManifest = await readSharedManifest();
  checkShared(entry, sharedManifest, remoteId);

  const moduleUrl = new URL(exposed, entryUrl).href;
  return import(moduleUrl);
}
