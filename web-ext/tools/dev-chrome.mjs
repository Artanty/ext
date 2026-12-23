#!/usr/bin/env node
// Dev launcher: Chrome for Testing + persistent profile + CDP on :9222, then
// (re)load web-ext/dist unpacked via Extensions.loadUnpacked. Persistence of
// the load across restarts is unreliable (Chrome validates MACs on
// Secure Preferences entries and drops ones written via CDP), so the launcher
// just installs it on every start — the toolbar click always works.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exe = '/Users/artyomantoshkin/.cache/puppeteer/chrome/mac_arm-157.0.8103.78/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const profile = path.join(os.homedir(), '.cache/web-ext-dev-profile');
const dist = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../dist');
const CDP = 'http://127.0.0.1:9222';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!fs.existsSync(exe)) { console.error('CfT not found at', exe); process.exit(1); }
fs.mkdirSync(profile, { recursive: true });

const child = spawn(exe, [
  `--user-data-dir=${profile}`,
  '--remote-debugging-port=9222',
  '--no-first-run',
  '--no-default-browser-check',
], { detached: true, stdio: 'ignore' });
child.unref();

async function waitForCdp(tries = 20) {
  for (let i = 0; i < tries; i++) {
    try { await fetch(`${CDP}/json/version`); return true; } catch { await sleep(500); }
  }
  return false;
}

if (await waitForCdp()) {
  const v = await (await fetch(`${CDP}/json/version`)).json();
  const ws = new WebSocket(v.webSocketDebuggerUrl);
  const res = await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('CDP timeout')), 10000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Extensions.loadUnpacked', params: { path: dist } }));
    ws.onmessage = (e) => { clearTimeout(t); resolve(JSON.parse(e.data)); };
    ws.onerror = (e) => { clearTimeout(t); reject(e); };
  });
  ws.close();
  if (res.error) { console.error('loadUnpacked failed:', JSON.stringify(res.error)); process.exit(1); }
  console.log('extension loaded:', res.result.id);
  console.log('side panel: click the toolbar icon (web-host must be up on :5173)');
} else {
  console.error('CfT launched but CDP never came up on :9222 — load dist/ manually via chrome://extensions');
}
