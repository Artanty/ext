# ext — decisions and progress log

Current thread: post-MVP polish (blue icon, .env build config, production feat badge).

## 2026-11-17 — RESULT: MVP of the schema-driven extension host (web-ext)

- Architecture: MV3 **side-panel-only** host (no popup; `sidePanel` PERMISSION required —
  the manifest `side_panel` key alone does not expose `chrome.sidePanel`, which is why
  the toolbar click initially did nothing). Toolbar click → side panel via
  `setPanelBehavior` + `action.onClicked` → `sidePanel.open` fallback.
- Remotes = **DivKit envelopes** (JSON, never code) composed at build time
  (`tools/compose.ts`, shared CSP-safe validator; Ajv is unusable — `new Function`
  violates MV3 CSP). Producer contract: know `sdui-remote-envelope.md`. DivKit web 33.x
  is **schema v2** (`items`, `typed` actions, `text_variable` — gotchas in the entry).
- Network sandbox: patched `window.fetch` → service worker → request admitted when ANY
  mounted remote's `netAllowlist` matches (union per page); blocked ⇒ synthetic 403 ⇒
  DivKit `on_fail_actions`. Builtin runtime remotes (`src/builtin.ts`): envelope fetched
  at runtime from feat, validated, cached in `chrome.storage.local` (offline fallback),
  mounted with variable overrides (`version`/`project`/`namespace`).
- version-display = feat's first SDUI feature: `feat/back/features/version-display/v5/sdui/`
  (v1–v4 JS versions untouched); rendered as the side-panel footer badge.
- E2E green (online + offline-cached) via Chrome for Testing; screenshots `web-ext/.e2e/`.

## 2026-11-17 — RESULT: githooklib 2.4.1 custom mode (published to npm)

- Custom mode config lives in the consumer's `build/.env`: `VBH_WEB_FOLDER`/`VBH_WEB_PATH`
  (+`VBH_BACK_*`), `VBH_DEPLOY_PUSH=false`, `VBH_DEPLOY_ONCOMMIT=replace-string` +
  `_FILE/_FIND/_REPLACE` (`${previousTagVersion}`→`${tagVersion}`; no tags yet ⇒ 6-digit
  literal fallback). No config ⇒ exact pre-2.4 behavior (noy/stat/feat unaffected).
- GOTCHA: the handler cannot run in pre-commit (COMMIT_EDITMSG still holds the previous
  commit's message) and staging in commit-msg does NOT land in the commit. It runs in
  post-commit: replace + `git add` + `--amend --no-verify --no-edit`; the amend re-triggers
  post-commit, pattern no longer matches → falls through to tag creation. Self-terminating.
- GOTCHA: npm `file:<dir>` deps are SYMLINKED on npm 10 — lifecycle scripts run inside the
  githooklib source repo. Local seats must install via `npm pack` tarball. (ext now on
  registry `^2.4.1`; switching file:→registry needs `rm -rf node_modules package-lock.json`.)
- GOTCHA: npm runs postinstall with cwd = package dir, so the installer now targets the
  seat via `INIT_CWD`; `.gitignore` is created/completed idempotently (node_modules/.env/logs).
- ext wiring: `build/` seat; version bump source = `web-ext/package.json` (1.0.3 = web
  slot; tags `v0.0.0.1.0.x`); `TAG_VERSION` literal in `web-ext/src/version.ts` shown in
  the side-panel header. `manifest.json` keeps its own 4-part version (Chrome rejects 6).

## 2026-11-17 — RESULT: flat layout + .env build config + production feat

- `app/` nesting removed: `src/`, `public/`, `dist/` live at `web-ext/` root; the root
  `package.json` is both workspace root and host package.
- `web-ext/.env` (gitignored, `.env.example` committed) is read at BUILD time by
  `tools/build.mjs`: `FEAT_ORIGIN` injected via esbuild `define` and into manifest
  `host_permissions` via the `__FEAT_ORIGIN__` token — origin and permission cannot drift.
- `FEAT_ORIGIN=https://feat.twc1.net`: badge verified live against production. Local
  `python3 app.py` in feat/back (port 5477) only needed for feat development.
- Icons: `tools/make-icons.mjs` (node-only PNG writer) → blue rounded square + white w,
  16/32/48/128, wired into `icons` + `action.default_icon`.

## Open threads

- feat v5 details line trimmed to `namespace: web-ext` (edited in place — v5 still
  uncommitted in feat; needs feat redeploy + one side-panel reopen to refresh the cache).
- Deferred: code-module escape hatch, `latest`-following hot-swap, visual authoring,
  content-script UI, CWS upload, badge cold-start retry on feat Passenger wake.
