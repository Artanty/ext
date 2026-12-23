// Remote registry + loader — Native-Federation-shaped, but without import maps.
//
// MV3 extension pages cannot have import maps (inline, appended, blob-shimmed:
// all CSP-blocked), so remotes are built with their shared deps externalized to
// FIXED paths under shared/ (e.g. every remote's `import 'react'` is rewritten
// to '../../shared/react.js'). Because ES module identity is the resolved URL,
// all remotes + the host observe ONE instance of each shared lib — singletons
// without any runtime negotiation machinery.
//
// The negotiation NF would do at runtime we do here explicitly, before mount:
// each remoteEntry.json declares `shared: { name: range }`; shared/manifest.json
// declares what's actually packaged. A remote needing an incompatible shared
// lib is refused with a clear error instead of crashing later.

export const REMOTES = {
  'react-notes': { entry: 'remotes/react-notes/remoteEntry.json' },
  'react-counter': { entry: 'remotes/react-counter/remoteEntry.json' },
  'ng-placeholder': { entry: 'remotes/ng-placeholder/remoteEntry.json' },
  'lang': { entry: 'remotes/lang/remoteEntry.json' },
  'disc': { entry: 'remotes/disc/remoteEntry.json' },
};

function rel(base, p) {
  // both are extension-root-relative; join and normalize './' and '../'
  const parts = (base.split('/').slice(0, -1).concat(p.split('/')));
  const out = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

const resolveUrl = (p) =>
  typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function'
    ? chrome.runtime.getURL(p)
    : new URL(p, window.location.href).href;

export async function readSharedManifest() {
  const res = await fetch(resolveUrl('shared/manifest.json'));
  if (!res.ok) throw new Error('shared/manifest.json missing — run npm run build');
  return res.json();
}

// naive semver check: exact equality or '^x.y.z' within the same major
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
  const entryUrl = resolveUrl(reg.entry);
  const res = await fetch(entryUrl);
  if (!res.ok) throw new Error(`remote "${remoteId}": ${reg.entry} -> HTTP ${res.status}`);
  const entry = await res.json();

  const exposed = (entry.exposes || {})[expose];
  if (!exposed) throw new Error(`remote "${remoteId}" does not expose "${expose}"`);

  const sharedManifest = await readSharedManifest();
  checkShared(entry, sharedManifest, remoteId);

  // exposed path is relative to the remoteEntry; pre-import shared libs once
  // (URL identity makes this the same instance every remote later resolves)
  for (const name of Object.keys(entry.shared || {})) {
    const file = sharedManifest[name] && sharedManifest[name].file;
    if (file) await import(resolveUrl(file));
  }

  const moduleUrl = resolveUrl(rel(reg.entry, exposed));
  return import(moduleUrl);
}
