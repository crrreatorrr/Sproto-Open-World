// Run with node tests/e2e/moonlit-menus.mjs [--shots DIRECTORY].
// Exercises the same controls as a player, with an isolated browser save.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

process.env.SOW_LOCAL_SAVE = '0';
const server = await createServer({ server: { port: 5199, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const origin = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
if (shots) await mkdir(shots, { recursive: true });

async function shot(page, name) {
  if (!shots) return;
  await page.locator('#splash, .veil.active').waitFor({ state: 'hidden' });
  await page.evaluate(async () => {
    const background = getComputedStyle(document.querySelector('.screen.active')).backgroundImage;
    const url = background.match(/url\(["']?(.*?)["']?\)/)?.[1];
    if (url) {
      const image = new Image();
      image.src = url;
      await image.decode();
    }
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: path.join(shots, name + '.png') });
}
const screen = (page, id) => page.locator('#screen-' + id + '.active');
const button = (page, id, name) => screen(page,id).getByRole('button', { name, exact: true });
const active = page => page.evaluate(() => document.activeElement.textContent);
const playing = page => page.waitForFunction(() => window.__qa.state().state === 'playing',null,{ timeout: 180000 });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await screen(page,'title').waitFor();
  await shot(page,'Title');
  await button(page,'title','Settings').click();
  assert.equal(await active(page), 'Audio');
  await shot(page,'Settings');
  for (const group of ['Graphics','Motion','Look and feel','Audio']) {
    await screen(page,'settings').locator('[data-group="' + group + '"]').click();
    const row = screen(page,'settings').locator('[data-setting]').first();
    if (await row.evaluate(e => e.tagName === 'INPUT')) {
      const before = await row.inputValue();
      await row.press('ArrowLeft');
      if (before === await row.inputValue()) await row.press('ArrowRight');
      assert.notEqual(await row.inputValue(),before);
    } else {
      const before = await row.innerText();
      await row.click();
      assert.notEqual(await row.innerText(),before);
    }
  }
  const prefs = await page.evaluate(() => localStorage.getItem('sow.settings'));
  await button(page,'settings','Controls').click();
  await screen(page,'controls').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await active(page),'Controls');
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await screen(page,'title').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('sow.settings')),prefs);

  await button(page,'title','Play').click();
  for (const id of ['wizard','soldier','pepe_warrior','pepe']) {
    const plaque = screen(page,'classes').locator('[data-class="' + id + '"]');
    await plaque.click();
    assert.equal(await plaque.getAttribute('aria-pressed'),'true');
    assert.equal(await active(page),'Begin adventure');
  }
  await screen(page,'classes').locator('[data-class=wizard]').click();
  await shot(page,'Class selector');
  await button(page,'classes','Begin adventure').click();
  await playing(page);
  await page.waitForFunction(() => window.__qa.state().tick > 4);
  await page.keyboard.press('Escape');
  const tick = await page.evaluate(() => window.__qa.state().tick);
  await button(page,'pause','Journal').click();
  const tabs = new Set();
  for (let i=0; i<7; i++) {
    tabs.add(await page.evaluate(() => window.__qa.state().menuTab));
    await page.keyboard.press('KeyE');
  }
  assert.equal(tabs.size,7);
  assert.equal(await page.evaluate(() => window.__qa.state().tick),tick);
  await page.keyboard.press('Escape');
  await screen(page,'pause').waitFor();
  await button(page,'pause','Resume').click();
  await page.keyboard.press('KeyJ');
  await screen(page,'menu').waitFor();
  assert.equal(await page.evaluate(() => window.__qa.state().menuTab),'quests');
  await screen(page,'menu').locator('[data-find-quest]').click();
  await playing(page);
  await page.keyboard.press('Escape');
  await screen(page,'pause').locator('.quest-inscription[data-tracked]').waitFor();
  const tracked = await screen(page,'pause').locator('.quest-inscription strong').innerText();
  await shot(page,'Pause');
  await button(page,'pause','Settings').click();
  assert.equal(await screen(page,'settings').locator('.quest-bookmark').innerText(),tracked);
  await page.keyboard.press('Escape');
  await button(page,'pause','Resume').click();
  await page.keyboard.press('KeyI');
  await screen(page,'menu').waitFor();
  assert.equal(await page.evaluate(() => window.__qa.state().menuTab),'gear');
  await page.keyboard.press('Escape');

  // Create a real autosave fixture from the running session, then exercise both recovery paths.
  await page.evaluate(() => window.__qa.app.writeSaveNow());
  await page.keyboard.press('Escape');
  await button(page,'pause','Quit to title').click();
  await button(page,'title','Continue').waitFor();
  await shot(page,'Title with saved adventure');
  const save = await page.evaluate(() => localStorage.getItem('sow.save'));
  assert.ok(save);
  await button(page,'title','New game').click();
  await screen(page,'classes').locator('[data-class=soldier]').click();
  await button(page,'classes','Begin adventure').click();
  assert.equal(await active(page),'Keep existing save');
  await page.keyboard.press('Enter');
  await screen(page,'classes').waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('sow.save')),save);
  await page.keyboard.press('Escape');
  await page.evaluate(raw => {
    localStorage.setItem('sow.save.bak',raw);
    localStorage.setItem('sow.save','damaged');
  },save);
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await button(page,'title','Continue').waitFor();
  assert.match(await screen(page,'title').locator('.save-notice').innerText(),/backup/i);
  await button(page,'title','Continue').click();
  await playing(page);
  await page.keyboard.press('Escape');
  await button(page,'pause','Quit to title').click();
  await button(page,'title','New game').click();
  await screen(page,'classes').locator('[data-class=soldier]').click();
  await button(page,'classes','Begin adventure').click();
  await button(page,'replace','Replace and begin').click();
  await page.waitForFunction(() => window.__qa.app.sim?.playerEntity(0)?.progress?.class==='soldier',null,{timeout:120000});
  await page.close();

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  phone.setDefaultTimeout(60000);
  phone.on('pageerror',e => errors.push(e.message));
  await phone.goto(origin + '?yard=1', { waitUntil: 'domcontentloaded' });
  await button(phone,'title','Play').tap();
  await screen(phone,'classes').locator('[data-class=pepe]').tap();
  await shot(phone,'Touch selector');
  assert.ok(await phone.evaluate(() => document.querySelector('.screen.active').scrollWidth <= innerWidth));
  await button(phone,'classes','Begin adventure').tap();
  await phone.getByRole('button',{name:'Pause game'}).tap({ timeout: 180000 });
  await button(phone,'pause','Settings').tap();
  const volume = screen(phone,'settings').getByRole('slider',{ name:'Master volume' });
  const r = await volume.boundingBox();
  await phone.touchscreen.tap(r.x + r.width * .2,r.y + r.height/2);
  assert.equal(Number(await volume.inputValue()),.2);
  await phone.touchscreen.tap(r.x + r.width * .8,r.y + r.height/2);
  assert.equal(Number(await volume.inputValue()),.8);
  await phone.keyboard.press('ArrowLeft');
  assert.equal(Number(await volume.inputValue()),.7);
  await button(phone,'settings','Back').tap();
  await button(phone,'pause','Resume').tap();
  await playing(phone);
  await phone.reload({ waitUntil: 'domcontentloaded', timeout: 120000 });
  await button(phone,'title','Settings').tap();
  assert.equal(Number(await volume.inputValue()),.7);
  assert.deepEqual(errors,[]);
  console.log('Moonlit Shrine menus passed on desktop and touch.');
} finally {
  await browser.close();
  await server.close();
}
