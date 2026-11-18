# ext — decisions and progress log

Current thread: theme-changer feature (SDUI toggle) + sticky footer layout.

## 2026-11-18 — RESULT: stat-mini via feat thru + 30s fetch timeout (DONE, verified live)

- builtin.ts: stat-mini sourceUrl = `${FEAT_ORIGIN}/thru?target=<encoded ${STAT_ORIGIN}/mini/envelope.json>`; netAllowlist urlPrefix = `${FEAT_ORIGIN}/thru?target=` (query-string prefix — the rule must match the full relay URL). Direct Render URL kept only as the thru target; STAT_ORIGIN host_permission stays (harmless).
- registry.ts: `loadRuntimeEnvelope` caps the source fetch at 30s via Promise.race — the net bridge's patched fetch can't be aborted (SW relay owns the real fetch), so it's a race; the orphaned relay round-trip is harmless. Blackholed hosts now surface in the source-error row instead of pending forever.
- Verified in CfT (fresh profile): clicked Stat → fresh prod card in **24s** (`stat@github · master done · v1.0.22.1.0.28 · 18.11.2026, 08:21:22 → …`, screenshot `.e2e/thru-fresh.png`); no stat-mini error line. typecheck + 21 tests + build green.
- GOTCHA (e2e flake, not product): on some launches the startup sidepanel tab comes up dead (nav empty, no console) — `page.reload()` brings it back; harmless in real use.
- User note: to see it — chrome://extensions ↻ then reopen panel; first Stat click may take ~20-30s (thru + waking cold Render), later ones ~1-2s.

## 2026-11-18 — RESULT: ext→Render request test (why stat-mini stalls)

- Baseline from this machine: `curl` direct to `https://stat-3lmc.onrender.com` fails 000 after ~19s EVEN with DNS pinned to the real IP via `--resolve` (TCP-level blackhole, not DNS); the same envelope via feat thru (`feat.twc1.net/thru?target=…`) returns **200 in ~23s** (first call includes waking Render). Local DNS was also flaky this run (curl exit 6 for both hosts until `dig @1.1.1.1`).
- In Chrome for Testing with dist (STAT_ORIGIN=Render): clicking Stat produced NO error and NO card for 7+ minutes — chrome.fetch to a blackholed host pends indefinitely (packet drop ≠ refused). So on a blackhole network the error row never even appears; the card is just blank-pending. On the user's own profile the old card shows because their DNS fails FAST (router DNS flake) → immediate Failed to fetch → cached old envelope rendered.
- Conclusions: (1) stat-mini should be served via the feat thru route (only reliably reachable path to Render from this network); (2) `loadRuntimeEnvelope` needs a fetch timeout (AbortController, e.g. 30s) so blackholes surface in the source-error row instead of hanging forever. Both NOT built yet — follow-ups.

## 2026-11-18 — PLAN: explicit source-error row for runtime remotes + stat-mini → prod

- Why: stat-mini showed a stale cached envelope with zero indication — `loadRuntimeEnvelope` silently falls back to the chrome.storage cache when the source fetch fails, and the user has no way to tell (their browser→Render path is also historically blocked, so this will actually fire).
- Plan: `loadRuntimeEnvelope` returns `{envelope, fromCache, error?}`; new `[data-source-errors]` top row in sidepanel.html (styled in shell.css); shell.ts `setSourceError(id, msg|null)` maintains one line per remote (hidden when empty) at both call sites (nav builtin click + footer builtins). `.env` STAT_ORIGIN → prod render URL. Fresh fetch clears the line; fallback shows "<id>: source unreachable (<err>) — showing cached copy"; no-cache still throws to the existing error box + row.

## 2026-11-18 — RESULT: source-error row live (both paths verified)

- registry.ts: `loadRuntimeEnvelope` → `RuntimeEnvelopeResult {envelope, fromCache, error?}`; cache fallback now carries the source error instead of hiding it.
- sidepanel.html: `<div class="source-errors" data-source-errors hidden>` between header and card host; shell.css amber row (dark-theme variant), one ellipsized line per remote, `hidden` when empty. shell.ts `setSourceError(id, msg|null)` wired into nav-click and footer-builtin call sites; fresh fetch clears the remote's line.
- Verified in Chrome for Testing (fresh profiles, local stub on the always-permitted 127.0.0.1:8787): FRESH = card mounts, no row (`.e2e/source-fresh.png`); FALLBACK (stub killed) = `⚠ stat-mini: source unreachable (net bridge: TypeError: Failed to fetch) — showing cached copy` + cached card renders (`.e2e/source-fallback.png`); NO-CACHE = all three remotes list their failures in the row + error box. Screenshots in web-ext/.e2e/.
- `.env` STAT_ORIGIN back to prod `https://stat-3lmc.onrender.com` after testing; final build green (typecheck + 21 tests). NOTE for user: on your network the browser→Render fetch may still fail — now you'll SEE the amber row saying so instead of a mystery stale card.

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
