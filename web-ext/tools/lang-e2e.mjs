import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
fs.mkdirSync('.e2e', { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = '/Users/artyomantoshkin/.cache/puppeteer/chrome/mac_arm-157.0.8103.78/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const browser = await puppeteer.launch({
  executablePath: exe, headless: 'new',
  args: ['--disable-extensions-except=/Users/artyomantoshkin/server/ext/web-ext/dist',
         '--load-extension=/Users/artyomantoshkin/server/ext/web-ext/dist'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 200)));
const targets = await browser.waitForTarget((t) => t.type() === 'service_worker');
const extId = new URL(targets.url()).host;
console.log('extension id:', extId);
await page.goto(`chrome-extension://${extId}/sidepanel.html`, { waitUntil: 'load' });
await page.setViewport({ width: 420, height: 720 });
await sleep(1200);
console.log('nav:', await page.evaluate(() => [...document.querySelectorAll('#nav button')].map(b => b.textContent)));
await page.evaluate(() => [...document.querySelectorAll('#nav button')].find(b => b.textContent === 'lang').click());
await sleep(1500);
console.log('status:', JSON.stringify(await page.evaluate(() => document.getElementById('status')?.innerText ?? '')));
console.log('host:', await page.evaluate(() => document.querySelector('#card-host')?.innerHTML.slice(0, 300)));
await page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 200)));
console.log('lang-app mounted:', await page.evaluate(() => !!document.querySelector('.lang-app')));
console.log('selects:', await page.evaluate(() => document.querySelectorAll('.lang-app select option').length), 'language options');
await page.type('.lang-app textarea', 'sun');
await page.click('.lang-app .go');
await sleep(2500);
console.log('result:', await page.evaluate(() => document.querySelector('.lang-app .result .text')?.innerText ?? 'NONE'));
console.log('alts:', await page.evaluate(() => [...document.querySelectorAll('.lang-app .alt')].map(b => b.textContent)));
console.log('--- edit history row ---');
await page.click('.lang-app .row-texts');
console.log('edit ui:', await page.evaluate(() => !!document.querySelector('.row-edit textarea')));
await page.evaluate(() => { const t = document.querySelectorAll('.row-edit textarea')[1]; t.focus(); t.setSelectionRange(0, t.value.length); });
await page.type('.row-edit textarea:nth-of-type(1)', '');
await page.keyboard.type('EDITED');
await page.evaluate(() => [...document.querySelectorAll('.row-edit .go')].find(b => b.textContent === 'Save').click());
await sleep(1500);
console.log('after save, first row:', await page.evaluate(() => document.querySelector('.lang-app .row-texts .row-trans')?.innerText ?? 'NONE'));
await page.screenshot({ path: '.e2e/lang-dark.png' });
await browser.close();
