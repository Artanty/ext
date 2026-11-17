# web-ext — schema-driven Chrome extension host (side panel)

A Manifest V3 Chrome extension that acts as a **host for "remote" frontend apps** — but instead
of importing code, remotes ship a **DivKit JSON schema** (UI blocks + variables + expressions +
triggers + HTTP actions). The host renders schemas with the DivKit web renderer, so remotes are
pure data: the whole package stays Chrome-Web-Store-compliant (no remotely hosted code) and a
remote's UI can change without any code changes in the host.

**Side-panel-only**: there is no popup — the toolbar action opens the side panel
(`chrome.sidePanel.setPanelBehavior`). The side panel shows producer remotes, the host's deploy
version (`TAG_VERSION`) in the header, and a **version-display badge** in the footer — a DivKit
envelope fetched at runtime from the feat service (schema is data, so this is CWS-legal even
though remote *code* would be forbidden).

## Architecture

```
remotes/<id>/envelope.json            producer apps drop envelopes here (this repo = host only;
        │  tools/compose.ts           see know/entries/sdui-remote-envelope.md for the contract)
        ▼                             validates every envelope (same validator the runtime uses)
public/remotes/…                  bundled into the CRX at build time + registry.json
        │  tools/build.mjs            esbuild bundles 3 entries (sidepanel, options, background)
        ▼
dist/                             load unpacked / zip for CWS

feat back (port 5477)                 /version-display/v5/sdui/envelope.json — builtin remote
        │  fetched at runtime via the service-worker relay, cached in chrome.storage,
        ▼  host injects { version: TAG_VERSION, project, namespace } as variable overrides
src/builtin.ts → footer badge     (last-good copy is the offline fallback)
```

Deploy versioning: `../build/` seats **githooklib 2.4.0** (local tarball of `../../githooklib`
until published). Every commit touching `web-ext/` bumps `web-ext/package.json`'s patch (web slot of
the 6-digit tag `back.M.m.p.web.M.m.p`); a `-d` commit additionally rewrites the `TAG_VERSION`
literal in `src/version.ts` to the new tag (amended into the commit) and creates the tag
locally — pushes are disabled (`VBH_DEPLOY_PUSH=false` in `build/.env`). Current: 1.0.3 →
tag `0.0.0.1.0.3`. `manifest.json` keeps its own 4-part version (Chrome rejects 6 parts).

- **Renderer**: [`@divkitframework/divkit`](https://divkit.tech) web client (Apache-2.0, 0 deps,
  ~87 KB gzip), mounted imperatively via `render()` — no React.
- **Network sandbox**: DivKit's HTTP actions go through a patched `window.fetch` → relayed to the
  MV3 service worker → checked against the **union of the netAllowlists of all remotes mounted on
  the page** (a request passes when any mounted remote's rules admit it) → fetched by the worker
  (bounded by `host_permissions`). Blocked requests resolve to a synthetic `403`, so DivKit's
  `on_fail_actions` fire instead of crashing. Remotes never touch `chrome.*`.
- **Builtin runtime remotes** (`src/builtin.ts`): host-owned envelopes fetched at runtime
  (`sourceUrl` through the same relay), validated, cached in `chrome.storage.local` (offline
  fallback), and mounted with **variable overrides** the host injects (`version`/`project`/
  `namespace` for the footer badge).
- **Validation**: one hand-rolled CSP-safe validator (`packages/contracts/src/validate.ts`) runs at
  compose time **and** in the options-page inspector. (Not Ajv: its codegen uses `new Function`,
  which MV3 CSP forbids. `packages/contracts/schema/envelope.schema.json` documents the same rules.)
- **Pages**: the side panel renders remotes from the registry + builtin footer badge; the options
  page is a live **card inspector** (edit envelope JSON → validate + preview + DivKit errors). The
  inspector runs as remote id `inspector` with an empty allowlist — all its HTTP is blocked by design.

## Commands

```bash
npm install
npm run build        # compose (validate + bundle remotes) + bundle host -> dist
npm test             # vitest: envelope validation + allowlist matchers + full-picture fixture
npm run typecheck
npm run dev          # watch mode: rebuild on change (non-minified)
```

Load `app/dist` via `chrome://extensions` → *Load unpacked*. An empty `remotes/` builds a
working extension with an empty registry (the footer badge needs feat back on :5477, or falls
back to its cache).
For automated runs, branded Chrome blocks sideloaded extensions' pages — use Chrome for Testing,
and **always launch it with a fresh `--user-data-dir`** (a reused debug profile can keep a stale
service-worker instance that answers with old code — symptom: inexplicable 403s/hangs):

```bash
npx puppeteer browsers install chrome@stable
cp packages/contracts/test/fixtures/notes-envelope.json remotes/notes/envelope.json  # sample remote
(cd ../../feat/back && python3 app.py &)   # feat service on :5477 (badge envelope)
npm run build
node tools/e2e-server.mjs &                # local endpoint for the sample's HTTP submit
# launch Chrome for Testing with a FRESH profile:
#   --user-data-dir=$(mktemp -d) --load-extension=$PWD/app/dist --remote-debugging-port=9222 \
#   "chrome-extension://bccfmbfkibdelfgfgmmgpebfbpbcmlap/sidepanel.html"   # id pinned via manifest key
node tools/e2e.mjs online                  # badge/taps/trigger/submit; then stop feat and:
node tools/e2e.mjs offline                 # badge must render from cache
```

## Adding a remote

This repo contains only the host. A producer app ships one JSON file — the full contract
(schema, netAllowlist semantics, DivKit v2 requirements) lives in
`/Users/artyomantoshkin/server/know/entries/sdui-remote-envelope.md`, and
`packages/contracts/test/fixtures/notes-envelope.json` is the canonical working example
(exercised by `packages/contracts/test/full-picture.test.ts`). Drop the file into
`remotes/<remoteId>/envelope.json` and `npm run build` — it appears in the popup/side-panel nav.
Minimal shape:

```json
{
  "envelopeVersion": 1,
  "remoteId": "hello",
  "name": "Hello",
  "netAllowlist": [{ "urlPrefix": "https://api.example.com/v1/", "methods": ["GET", "POST"] }],
  "card": {
    "log_id": "hello",
    "variables": [{ "name": "count", "type": "integer", "value": 0 }],
    "states": [{
      "state_id": 0,
      "div": {
        "type": "container",
        "items": [
          { "type": "text", "text": "@{'Count: ' + toString(count)}", "font_size": 14,
            "actions": [{ "typed": { "type": "set_variable", "variable_name": "count",
                                     "value": { "type": "integer", "value": "@{count + 1}" } } }] }
        ]
      }
    }]
  }
}
```

### DivKit schema notes (33.x = **schema v2** — this bit us)

- Containers: **`items`**, not `children` (v1 docs/examples silently render nothing).
- Inputs: `text_variable` (not `variable_name`), `keyboard_type`, `hint_text`, and a required
  `accessibility.description`.
- Actions on components: non-URL actions must be wrapped in `typed` —
  `{ "typed": { "type": "set_variable", … } }` — including entries inside `variable_triggers[].actions`
  and `on_success_actions`/`on_fail_actions`. Flat `{ "type": "set_variable" }` is silently inert.
- Expressions: `"@{'Taps: ' + toString(counter)}"` (`toString`, not `string()`).
- The render input is `{ card: { log_id, states, … } }` — `log_id` is required.

### netAllowlist semantics

- A request passes when some rule's `urlPrefix` is a string prefix of the URL **and** the method is
  listed (`methods` omitted ⇒ GET only).
- Include the trailing slash to avoid sibling-path bypass (`…/v1/` won't match `…/v10/x`).
- The allowlist is additionally bounded by the extension's `host_permissions` — the worker cannot
  fetch origins Chrome doesn't grant.

## Dev mode (hot card swap)

`npm run dev` rebuilds on save; open the popup/side panel with `?dev=1`
(e.g. `chrome-extension://<id>/popup.html?dev=1`) and the page polls the bundled envelope,
re-rendering the card on change without reloading the extension.

## Deliberately out of scope (for now)

Code-module escape hatch (mount contract) for UI the DivKit vocabulary can't express ·
runtime schema refresh from a backend (schema is data — CWS-legal to fetch) · drag-drop visual
authoring · content-script UI (needs Shadow DOM + `web_accessible_resources`) · CWS upload.
