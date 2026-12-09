#!/usr/bin/env node
/**
 * The deferred chunks' loader (src/app/lazyImport.ts) in a real browser. A module whose fetch
 * failed stays failed for the life of the page: `import()` of it again rejects at once, without
 * asking the server. lazyImport gets it back under a fresh URL; when every try fails it shows the
 * Reload notice.
 *
 *   node tests/e2e/lazy-import.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5198, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();

let failures = 0;
function check(cond, what, detail = '') {
  if (cond) console.log(`  ok   ${what}`);
  else {
    failures++;
    console.log(`  FAIL ${what} ${detail}`);
  }
}

try {
  const page = await browser.newPage();
  // A blank page on the dev server's origin, so its modules load through Vite.
  await page.route(`${url}lazy-import-test.html`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>lazyImport</title><body></body>' }));
  // The target's first fetch fails, as a dropped connection would; any fresh URL loads it.
  const seen = { plain: 0, fresh: 0 };
  await page.route(/\/src\/ui\/menuTabs\.ts(\?.*)?$/, (r) => {
    const fresh = new URL(r.request().url()).searchParams.has('retry');
    if (fresh) {
      seen.fresh++;
      return r.continue();
    }
    seen.plain++;
    return r.abort('connectionreset');
  });
  // This one never loads.
  await page.route(/\/src\/ui\/rpgText\.ts(\?.*)?$/, (r) => r.abort('connectionreset'));
  await page.goto(`${url}lazy-import-test.html`);

  const r = await page.evaluate(async () => {
    const { lazyImport } = await import('/src/app/lazyImport.ts');
    const target = '/src/ui/menuTabs.ts';
    const out = {};
    // What lazyImport works around: the plain import fails, and fails again from the cache.
    out.first = await import(/* @vite-ignore */ target).then(() => 'loaded', (e) => String(e));
    out.again = await import(/* @vite-ignore */ target).then(() => 'loaded', (e) => String(e));
    const m = await lazyImport(() => import(/* @vite-ignore */ target), { label: 'the test chunk', stem: 'menuTabs', delayMs: 10 });
    out.tabs = m.MENU_TABS.map((t) => t.id);
    out.noticeAfterSuccess = !!document.querySelector('.lazy-reload');
    out.gaveUp = await lazyImport(() => import(/* @vite-ignore */ '/src/ui/rpgText.ts'), { label: 'the broken chunk', stem: 'rpgText', retries: 2, delayMs: 10 }).then(
      () => 'loaded',
      (e) => String(e),
    );
    const notice = document.querySelector('.lazy-reload');
    out.notice = notice?.textContent ?? null;
    out.reloadButton = notice?.querySelector('button')?.textContent ?? null;
    return out;
  });

  check(r.first !== 'loaded' && r.again !== 'loaded', 'a failed import() fails again from the cache', JSON.stringify([r.first, r.again]));
  check(seen.plain === 1, 'the browser asked the server for the failed URL only once', `(${seen.plain})`);
  check(Array.isArray(r.tabs) && r.tabs.includes('map'), 'lazyImport loads the chunk under a fresh URL', JSON.stringify(r.tabs));
  check(seen.fresh === 1, 'one fresh try was enough', `(${seen.fresh})`);
  check(!r.noticeAfterSuccess, 'no Reload notice when the retry worked');
  check(r.gaveUp !== 'loaded', 'a chunk that never loads rejects after the retries');
  check(/broken chunk/.test(r.notice ?? '') && r.reloadButton === 'Reload', 'then the Reload notice shows', JSON.stringify(r.notice));
} finally {
  await browser.close();
  await server.close();
}

console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
