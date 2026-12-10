import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildReport, CSV_PATH, DOC_PATH, KINDS } from '../../tools/placeholderReport';
import { EXPANSION_ASSETS } from '../../src/content/expansionAssets';

/**
 * docs/art/PLACEHOLDERS.md and .csv are generated from the live registries (tools/placeholderReport.ts).
 * A content PR that adds or replaces a placeholder regenerates them with `npm run assets:placeholders`;
 * this fails until it does.
 */
const ROOT = path.resolve(__dirname, '../..');
const report = buildReport();

describe('the placeholder inventory', () => {
  it('is current (run npm run assets:placeholders)', () => {
    expect(fs.readFileSync(path.join(ROOT, DOC_PATH), 'utf8'), DOC_PATH).toBe(report.md);
    expect(fs.readFileSync(path.join(ROOT, CSV_PATH), 'utf8'), CSV_PATH).toBe(report.csv);
  });

  it('lists every expansion registry asset, once per kind', () => {
    const keys = report.rows.map((r) => `${r.kind}:${r.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    const ids = new Set(report.rows.map((r) => r.id));
    for (const a of EXPANSION_ASSETS) expect(ids.has(a.id), a.id).toBe(true);
  });

  it('gives every row a placeholder, a status and a kind the guide covers', () => {
    const kinds = new Set<string>(KINDS.map(([k]) => k));
    for (const r of report.rows) {
      expect(kinds.has(r.kind), r.id).toBe(true);
      expect(r.placeholder, r.id).not.toBe('');
      expect(['placeholder', 'real']).toContain(r.status);
      if (r.status === 'real') expect(fs.existsSync(path.join(ROOT, 'public/assets', r.file)), `${r.id}: ${r.file}`).toBe(true);
    }
  });

  it('links each kind to its section in making-assets.md', () => {
    const guide = fs.readFileSync(path.join(ROOT, 'docs/art/making-assets.md'), 'utf8');
    const anchors = new Set([...guide.matchAll(/^## (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-')));
    for (const [, , anchor] of KINDS) expect(anchors.has(anchor), anchor).toBe(true);
  });
});
