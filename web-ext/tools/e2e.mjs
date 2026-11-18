/**
 * E2E for the side-panel-only extension. Phases (run with feat back up/down):
 *   node tools/e2e.mjs online   — full checks: notes card, footer version
 *                                 badge + theme toggle (runtime fetches from
 *                                 feat), badge expand, counter trigger, HTTP
 *                                 submit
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
const themeText = () => page.evaluate(() => document.querySelector('[data-builtin="theme-changer"]')?.innerText ?? '');
const shellTheme = () => page.evaluate(() => document.querySelector('.shell')?.dataset.theme ?? '');
const clickText = (label, scope = '[data-card-host] *, [data-version-host] *, [data-builtin="theme-changer"] *') => page.evaluate((l, sc) => {
    const el = [...document.querySelectorAll(sc)].find((n) => n.textContent === l);
    if (!el) throw new Error('no target ' + l);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}, label, scope);

console.log('--- footer version badge (right corner) ---');
console.log(JSON.stringify(await badgeText()), "(expect contains 'ext · 0.0.0.1.0.3')");

console.log('--- footer theme toggle (left corner) ---');
console.log(JSON.stringify(await themeText()), '(expect ☀ Light)');
await page.screenshot({ path: `${SHOT_DIR}${phase}-10-sidepanel.png` });

if (phase === 'online') {
    console.log('--- theme toggle flips shell + all cards ---');
    await clickText('☀ Light').catch((e) => console.log('click:', e.message));
    await sleep(400);
    console.log(JSON.stringify(await themeText()), '(expect ☾ Dark)');
    console.log(await shellTheme(), "(expect 'dark')");
    await page.screenshot({ path: `${SHOT_DIR}${phase}-15-dark.png` });
    await clickText('☾ Dark').catch((e) => console.log('click:', e.message));
    await sleep(400);
    console.log(await shellTheme(), "(expect back to 'light')");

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
