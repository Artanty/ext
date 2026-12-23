// E2E: connect to a running Chrome for Testing (CDP on :9222), load dist/
// unpacked via the Extensions.loadUnpacked domain (--load-extension is ignored
// by current CfT builds; loadUnpacked also regenerates the id, so we discover
// it from the loaded service worker instead of the pinned manifest key), open
// sidepanel.html and verify:
//   1. first remote mounts
//   2. switching remotes shows "same instance" — the URL-identity singleton proof
//   3. ng-placeholder mounts
//   4. featBus request/reply between host and remotes
import puppeteer from 'puppeteer-core';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });

// load (or reload) the unpacked extension, get its runtime id
const version = await (await fetch('http://127.0.0.1:9222/json/version')).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r), (rej) => (ws.onerror = rej));
const loadResult = await new Promise((resolve) => {
  ws.onmessage = (e) => resolve(JSON.parse(e.data));
  ws.send(JSON.stringify({ id: 1, method: 'Extensions.loadUnpacked', params: { path: new URL('../dist', import.meta.url).pathname } }));
});
if (loadResult.error) throw new Error('loadUnpacked failed: ' + JSON.stringify(loadResult.error));
const extensionId = loadResult.result.id;
console.log('loaded extension:', extensionId);
ws.close();

// fresh tab on the side panel (CDP goto to chrome-extension:// is allowed in CfT)
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
await page.goto(`chrome-extension://${extensionId}/sidepanel.html`, { waitUntil: 'load' });
await page.setViewport({ width: 420, height: 720 });
await sleep(1500);

const checkText = () => page.evaluate(() => document.querySelector('[data-singleton-check]')?.innerText ?? '');
const status = () => page.evaluate(() => document.getElementById('status')?.innerText ?? '');
const clickNav = (label) => page.evaluate((l) => {
  const el = [...document.querySelectorAll('#nav button')].find((b) => b.textContent === l);
  if (!el) throw new Error('no nav ' + l);
  el.click();
}, label);

console.log('--- footer version ---');
console.log(await page.evaluate(() => document.getElementById('version')?.innerText), '(expect 0.0.0.1.0.6)');

console.log('--- first remote (react-notes) ---');
console.log('status:', JSON.stringify(await status()), '(expect empty)');
console.log('singleton check:', JSON.stringify(await checkText()), '(expect "first remote to load")');

console.log('--- switch to react-counter: singleton proof ---');
await clickNav('react-counter');
await sleep(1200);
console.log('singleton check:', JSON.stringify(await checkText()), '(expect "same instance as first remote ✓")');
await page.screenshot({ path: '.e2e/02-counter.png' });

console.log('--- ng-placeholder ---');
await clickNav('ng-placeholder');
await sleep(800);
console.log('status:', JSON.stringify(await status()), '(expect empty)');

console.log('--- featBus: host ping + remote echo ---');
await clickNav('react-notes');
await sleep(1000);
console.log(JSON.stringify(await page.evaluate(() => window.featBus.request('host/ping', {}))), '(expect pong)');
console.log(JSON.stringify(await page.evaluate(() => window.featBus.request('remote/notes/echo', { hi: 1 }, { timeoutMs: 2000 }).catch((e) => e))), '(expect echoed)');

await browser.disconnect();
