/**
 * E2E for the side-panel-only extension. Phases (run with feat back up/down):
 *   node tools/e2e.mjs online   — full checks: notes card, header TAG_VERSION,
 *                                 version-display badge (runtime fetch from feat),
 *                                 badge expand, counter trigger, HTTP submit
 *   node tools/e2e.mjs offline  — with feat back DOWN: badge must render from
 *                                 the chrome.storage cache
 */
import puppeteer from 'puppeteer-core';

const SHOT_DIR = new URL('../.e2e/', import.meta.url).pathname;
const phase = process.argv[2] ?? 'online';

// The manifest pins a public key, so the id is deterministic.
const extensionId = 'bccfmbfkibdelfgfgmmgpebfbpbcmlap';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.connect({
    browserURL: 'http://127.0.0.1:9222',
    defaultViewport: null,
});

// Chrome is launched with the side panel as its startup tab; claim it (CDP
// goto to chrome-extension:// is refused in branded Chrome, allowed in CfT).
let page = null;
for (let i = 0; i < 20 && !page; i++) {
    const target = (await browser.targets()).find(
        (t) => t.type() === 'page' && t.url().startsWith(`chrome-extension://${extensionId}/sidepanel.html`)
    );
    page = target ? await target.page() : null;
    if (!page) await sleep(500);
}
if (!page) throw new Error('sidepanel tab not found');
await page.bringToFront();
await page.goto(`chrome-extension://${extensionId}/sidepanel.html`, { waitUntil: 'load' }).catch((e) => console.log('goto:', e.message.split('\n')[0]));
await page.setViewport({ width: 420, height: 720 });
page.on('console', (m) => console.log('[page]', m.type(), m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));

await sleep(2000);

const cardText = () => page.evaluate(() => document.querySelector('[data-card-host]')?.innerText ?? '');
const badgeText = () => page.evaluate(() => document.querySelector('[data-version-host]')?.innerText ?? '');
const headerVersion = () => page.evaluate(() => document.querySelector('.shell-version')?.textContent ?? '');
const clickText = (label) => page.evaluate((l) => {
    const el = [...document.querySelectorAll('[data-card-host] *, [data-version-host] *')].find((n) => n.textContent === l);
    if (!el) throw new Error('no target ' + l);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}, label);

console.log('--- header TAG_VERSION label ---');
console.log(await headerVersion(), '(expect 0.0.0.1.0.3)');

console.log('--- version-display badge (footer) ---');
console.log(JSON.stringify(await badgeText()), "(expect contains 'ext · 0.0.0.1.0.3')");
await page.screenshot({ path: `${SHOT_DIR}${phase}-10-sidepanel.png` });

if (phase === 'online') {
    console.log('--- badge expand (variables from feat card + host overrides) ---');
    await clickText('ext · 0.0.0.1.0.3').catch((e) => console.log('click:', e.message));
    await sleep(400);
    console.log(JSON.stringify(await badgeText()), '(expect namespace detail line)');

    console.log('--- notes card: taps + trigger ---');
    console.log((await cardText()).split('\n').slice(0, 3).join(' | '));
    for (let i = 0; i < 5; i++) {
        await clickText('Tap: counter +1');
        await sleep(150);
    }
    await sleep(400);
    console.log((await cardText()).split('\n').slice(1, 3).join(' | '), '(expect Taps: 5 / counter is high)');

    console.log('--- notes card: HTTP submit via SW allowlist ---');
    await clickText('Send note (HTTP POST)');
    await sleep(1200);
    console.log((await cardText()).split('\n')[2], "(expect Status: sent ✓)");
    await page.screenshot({ path: `${SHOT_DIR}online-20-full.png` });
} else {
    console.log('--- offline fallback: badge from cache ---');
    console.log(JSON.stringify(await badgeText()), "(expect still 'ext · 0.0.0.1.0.3', no error)");
    await page.screenshot({ path: `${SHOT_DIR}offline-10-cached.png` });
}

await browser.disconnect();
console.log(`E2E ${phase.toUpperCase()} DONE`);
