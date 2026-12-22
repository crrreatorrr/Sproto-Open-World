import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bootFailure } from '../../src/app/bootFailure';

/** The splash before the game is up: why it could not start (QA EDGE-08), and one that never does (QA EDGE-09). */
describe('the splash', () => {
  afterEach(() => vi.useRealTimers());

  it("without WebGL says so, and doesn't blame the connection", () => {
    const text = bootFailure(new Error('THREE.WebGLRenderer: Error creating WebGL context.'));
    expect(text).toContain('WebGL');
    expect(text).toContain('hardware acceleration');
    expect(text).not.toContain('connection');
  });

  it('any other failure keeps its message and the connection hint, with one full stop', () => {
    expect(bootFailure(new Error('Failed to fetch dynamically imported module.'))).toBe(
      'The game could not load: Failed to fetch dynamically imported module. Check your connection and reload.',
    );
    expect(bootFailure('nope')).toBe('The game could not load: nope. Check your connection and reload.');
  });

  it('offers a reload after a while, unless the game is up or has already said what went wrong', () => {
    vi.useFakeTimers();
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
    const start = (p: { textContent: string } | null) => new Function('document', 'setTimeout', script)({ querySelector: (q: string) => (q === '#splash:not(.failed) p' ? p : null) }, setTimeout);
    const p = { textContent: 'Loading Sproutvale…' };
    start(p);
    vi.advanceTimersByTime(15_000);
    expect(p.textContent).toBe('Loading Sproutvale…');
    vi.advanceTimersByTime(10_000);
    expect(p.textContent).toContain('reload');
    start(null);
    expect(() => vi.advanceTimersByTime(30_000)).not.toThrow();
  });
});
