# ext — agent rules

## Rules

1. **On every session start** — read `DECISIONS.md` to understand prior decisions and context.
2. **Before every code action** — write the planned next steps in `DECISIONS.md`.
3. **After every code action** — write progress/results in `DECISIONS.md`.
4. **Rotate `DECISIONS.md` when it gets too big** — explicitly flag it to the user; at ~250
   lines move everything except the current thread into `DECISIONS-archive.md` and leave a
   one-line pointer in `DECISIONS.md`. Never delete history.

## Git and commits

- Do not commit unless explicitly asked.
- Commit messages must have a plain imperative subject. Never append `-d` or `-d;` (nor any
  other suffix token): `-d` is the deploy marker consumed by githooklib — deploy decisions
  are the user's.
- Versioning is automatic: `build/` seats githooklib; every commit touching `web-ext/`
  bumps the web slot (`web-ext/package.json`), a `-d` commit also rewrites the
  `TAG_VERSION` literal in `web-ext/src/version.ts` (amended in) and tags locally.
  Pushes are disabled (`VBH_DEPLOY_PUSH=false` in `build/.env`, which is local/gitignored).

## Project guidelines

- Repo layout: `web-ext/` is the whole Chrome-extension host (source `src/`, static
  `public/`, output `dist/`, shared code `packages/contracts/`, build tools `tools/`,
  producer-app envelopes land in `web-ext/remotes/<id>/envelope.json`).
- Build/test: `npm run build` / `npm test` / `npm run typecheck` / `npm run dev` — always
  from `web-ext/`, never from the repo root.
- Remotes are **DivKit JSON envelopes, never code**; the producer contract lives in
  `/Users/artyomantoshkin/server/know/entries/sdui-remote-envelope.md` (read it before
  touching envelope handling). DivKit web = schema v2 — gotchas are in that entry.
- Build-time config comes from `web-ext/.env` (see `.env.example`); currently
  `FEAT_ORIGIN=https://feat.twc1.net`. `.env` is gitignored.
- E2E: branded Chrome blocks sideloaded extension pages — use Chrome for Testing and a
  **fresh `--user-data-dir` per run** (reused debug profiles keep stale service-worker
  instances; symptom: phantom 403s/hangs). `node tools/e2e.mjs online|offline` from
  `web-ext/`, `tools/e2e-server.mjs` is the local HTTP stub for the notes envelope.
- Follow existing code conventions and style. Prefer editing existing files over
  creating new ones.
- More guides: `/Users/artyomantoshkin/server/know/README.md` (index) — e.g.
  `entries/sdui-remote-envelope.md`, `entries/deploy-slave.md`, `entries/rules.md`.
