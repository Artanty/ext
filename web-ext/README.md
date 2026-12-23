# web-ext

Vanilla-JS Chrome MV3 side-panel host loading **Native-Federation-shaped remotes**
(Angular + React) — without import maps, which MV3 structurally blocks on
extension pages.

## Architecture

- **Singleton shared libs via URL identity.** Shared deps (react, react-dom) are
  built once into `dist/shared/*.js` at fixed paths. Every remote's build
  externalizes them to those exact paths, so all importers resolve the same
  `chrome-extension://<id>/shared/react.js` → one module instance. No runtime
  negotiation: each `remoteEntry.json` declares `shared: { name: ^range }` and
  `shared/manifest.json` declares what's packaged; the host refuses incompatible
  remotes before mount (`src/registry.js`).
- **featBus** (feat feature-contract v1) is the communication layer inside the
  panel: host and all remotes share `document`, so `window.featBus`
  signal/request/serve works everywhere with zero wiring. `src/bus-bridge.js` +
  `src/sw.js` relay envelopes to other extension contexts (SW etc.) over
  `chrome.runtime`. Remotes never touch `chrome.*`.
- **Remotes** live in `remotes-dev/` (spike-grade; real apps will use
  `@angular-architects/native-federation` for Angular and
  `@softarc/native-federation-esbuild` for React with the same skip/externals
  setup). The host contract is unchanged: `remoteEntry.json` + relative-import
  ESM chunks + `mount(el)` export.

Previous DivKit/SDUI host: `../web-ext-sdui` (frozen).

## Build & run

```
npm install
npm run build     # -> dist/ ; load dist/ unpacked in chrome://extensions
```

## E2E (Chrome for Testing)

CfT is pinned at `../web-ext-sdui/chrome/mac_arm-158.0.8127.36/` — always with a
fresh user-data-dir (stale SW otherwise). NOTE: current CfT builds ignore
`--load-extension`-style id pinning and regenerate the extension id, so the e2e
script loads `dist/` itself via the CDP `Extensions.loadUnpacked` domain and
discovers the runtime id — just launch Chrome and run the script:

```
"../web-ext-sdui/chrome/mac_arm-158.0.8127.36/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" \
  --user-data-dir=$(mktemp -d) --remote-debugging-port=9222 --no-first-run about:blank &
npm run e2e
```
