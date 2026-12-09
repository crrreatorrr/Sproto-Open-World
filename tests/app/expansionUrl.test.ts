import { describe, expect, it } from 'vitest';
import { failedChunkUrl } from '../../src/app/expansion';

/** A failed import names the chunk in its message on Chromium and Firefox; the retry asks for that URL afresh. */
describe('the expansion chunk named by a failed import', () => {
  it('reads the URL from each browser that gives one', () => {
    const built = 'https://example.test/game/build/ExpansionContent-CrgUlE9U.js';
    expect(failedChunkUrl(new TypeError(`Failed to fetch dynamically imported module: ${built}`))).toBe(built);
    expect(failedChunkUrl(new TypeError(`error loading dynamically imported module: ${built}`))).toBe(built);
    expect(failedChunkUrl(new TypeError('Failed to fetch dynamically imported module: http://localhost:5180/src/content/ExpansionContent.ts'))).toBe('http://localhost:5180/src/content/ExpansionContent.ts');
    // A retry's own URL, failing again: it is read whole, and the next retry replaces the query.
    expect(failedChunkUrl(new TypeError(`Failed to fetch dynamically imported module: ${built}?retry=2`))).toBe(`${built}?retry=2`);
  });

  it('gives nothing where the browser names no module (Safari), so the app offers a reload', () => {
    expect(failedChunkUrl(new TypeError('Importing a module script failed.'))).toBeNull();
    expect(failedChunkUrl(new TypeError('Failed to fetch dynamically imported module: https://example.test/build/App-x.js'))).toBeNull();
    expect(failedChunkUrl('offline')).toBeNull();
  });
});
