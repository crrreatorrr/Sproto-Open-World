import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { partArg, partOf } from './parts.mjs';

/** How a long browser test is split into parts (camps.mjs --part 2/3), and that CI leaves none and no test out. */
describe('parts of a browser test', () => {
  it('puts every camp in exactly one part, in order, and leaves no part empty', () => {
    for (let camps = 1; camps <= 40; camps++) {
      const list = Array.from({ length: camps }, (_, i) => `camp ${i}`);
      for (let parts = 1; parts <= 5; parts++) {
        const split = Array.from({ length: parts }, (_, i) => partOf(list, i + 1, parts));
        expect(split.flat(), `${camps} camps in ${parts} parts`).toEqual(list);
        const sizes = split.map((p) => p.length);
        if (camps >= parts) expect(Math.min(...sizes), `${camps} camps in ${parts} parts`).toBeGreaterThan(0);
        expect(Math.max(...sizes) - Math.min(...sizes), `${camps} camps in ${parts} parts`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('reads the option, and means everything without it', () => {
    expect(partArg([])).toEqual([1, 1]);
    expect(partArg(['--shots', 'out'])).toEqual([1, 1]);
    expect(partArg(['--shots', 'out', '--part', '2/3'])).toEqual([2, 3]);
    expect(partArg(['--part', '3/3'])).toEqual([3, 3]);
  });

  it('refuses a wrong value', () => {
    for (const value of ['', '2', '0/3', '4/3', '1/0', '0/0', '-1/3', '1.5/3', '2/3/4', 'a/b', '2/3x', '--shots']) {
      expect(() => partArg(['--part', value]), value).toThrow('--part 2/3');
    }
    expect(() => partArg(['--part'])).toThrow();
    expect(() => partArg(['--part=2/3'])).toThrow();
    expect(() => partArg(['--parts', '2/3'])).toThrow();
    expect(() => partArg(['--part', '1/3', '--part', '2/3'])).toThrow();
  });

  it('CI runs the first six tests of test:e2e, each exactly once, the camps in all their parts', () => {
    const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    const six: string[] = JSON.parse(read('package.json')).scripts['test:e2e'].split(' && ').slice(0, 6);
    const workflow = read('.github/workflows/ci.yml');
    const runs = workflow.matchAll(/^ +(?:- )?run: (node tests\/e2e\/.+)$/gm);
    const ci = [...runs].flatMap((m) => m[1].split(' && '));
    const camps = 'node tests/e2e/camps.mjs';
    const parts = ci.filter((c) => c.startsWith(`${camps} `));
    expect(parts.length).toBeGreaterThan(0);
    expect(parts).toEqual(parts.map((_, i) => `${camps} --part ${i + 1}/${parts.length}`));
    expect([...ci.filter((c) => !parts.includes(c)), camps].sort()).toEqual([...six].sort());
    // The list alone runs nothing: a step has to run it, and nothing in the workflow may be skipped or allowed to fail.
    expect(workflow).toMatch(/^ {6}- run: \$\{\{ matrix\.run \|\| 'exit 1' \}\}$/m);
    expect(workflow).not.toMatch(/^[ -]*(?:if|continue-on-error):/m);
  });
});
