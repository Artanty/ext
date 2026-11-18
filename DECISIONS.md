# ext — decisions and progress log

Current thread: theme-changer feature (SDUI toggle) + sticky footer layout.

## 2026-11-18 — RESULT: theme-changer feature + sticky footer

- feat: `back/features/theme-changer/v1/sdui/envelope.json` (sdui-only, no js-web).
  Card deliberately declares NO `theme` variable — it references the host's shared
  global (DivKit `set_variable` resolves the global controller FIRST, so card-local
  declarations would be shadowed anyway). One tappable text flips
  `theme` via expression ternary; `text_color` expression also works.
- Host theme plumbing (src/shell.ts): one `createGlobalVariablesController()` shared
  by every `mountCard` (new `globals`/`theme` opts in divk/mount.ts) + a `theme`
  string global. Subscribe → flip `.shell[data-theme]` CSS vars (dark palette),
  `instance.setTheme()` on all live instances, persist to `chrome.storage.local`.
  Restored on load; unknown values ignored.
- BUILTIN_REMOTES += `theme-changer` (footer, FEAT_ORIGIN). Footer reworked: sticky
  `.shell-footer` flex bar — theme slot left (`[data-builtin="theme-changer"]`),
  version-display right (`[data-builtin="version-display"]`, keeps `data-version-host`
  for e2e). Header TAG_VERSION label REMOVED (shell-version css dropped too).
- E2E (local feat :5477, fresh CfT profile): online green incl. toggle flips
  light→dark→light (shell + all cards), offline green (both footer remotes from
  chrome.storage cache). Dark screenshot `.e2e/online-15-dark.png`. `.env` restored
  to production FEAT_ORIGIN + rebuilt.
- GOTCHA: the SW fetch relay forwards only method/headers/body — the page's
  `cache: 'no-store'` is dropped, so stale envelopes can come from the SW-side HTTP
  cache during envelope iterations; fresh `--user-data-dir` per iteration is the fix.
- Producer contract implication (not yet written into know entry): theme-aware cards
  use `@{theme == 'dark' ? ...}` expressions or DivKit dual-value colors; the global
  always exists in the ext host. Notes envelope is static-colored (stays light) — fine.
- NOT done: feat redeploy (uncommitted in feat), know-entry contract note for `theme`.

## 2026-11-17 — RESULT: stat-mini remote (stat /mini widget as SDUI envelope)

- First third-party builtin remote: stat's /mini deploy widget, latest-run-only, served by the stat backend as a server-rendered DivKit envelope (`GET /mini/envelope.json`, data baked in server-side — DivKit can't fetch/parse).
- `STAT_ORIGIN` build-time env (default prod `https://stat-3lmc.onrender.com`): esbuild define for `src/builtin.ts` + `__STAT_ORIGIN__/*` token in manifest host_permissions (same drift-proof pattern as FEAT_ORIGIN). New BUILTIN_REMOTES row `stat-mini`, mount 'nav', GET allowlist on STAT_ORIGIN.
- Verified in Chrome for Testing (fresh profile, CDP): nav shows Notes|Stat, Stat card mounts with the full run timeline (screenshot `.e2e/stat-mini.png`); envelope passes contracts validateEnvelope. typecheck + tests + build green.
- Env notes: local `.env` STAT_ORIGIN=http://127.0.0.1:3230 for e2e; cold Render ~30s on first fetch (error box until reopen) — retry deferred, same as feat badge. stat back NOT yet deployed (needs stat `-d`).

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
