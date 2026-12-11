import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';

/**
 * Expansion rule (spec §5.5): today's quests change only where you collect things, never what anyone
 * says. The fixture is the DIALOGUE table as it was on e7fa028; a new graph may be added, an old one
 * may not change. An expansion may give an old character new lines (packs/expansion.ts
 * `dialoguePatches`): new nodes, and new entry rules spliced in among the old ones. Every old node
 * stays exactly as it was, and the old entry rules stay, in their old order.
 */
const FROZEN: Record<string, DialogueGraph> = JSON.parse(readFileSync('tests/content/fixtures/dialogue-e7fa028.json', 'utf8'));

describe('dialogue frozen at e7fa028', () => {
  it('no old line changes', () => {
    expect(Object.keys(FROZEN).length).toBeGreaterThan(0);
    for (const [id, graph] of Object.entries(FROZEN)) {
      const now = DIALOGUE[id];
      expect(now, id).toBeDefined();
      const { entry, nodes, ...rest } = graph;
      const { entry: nowEntry, nodes: nowNodes, ...nowRest } = now;
      expect(nowRest, id).toEqual(rest);
      for (const [nid, node] of Object.entries(nodes)) expect(nowNodes[nid], `${id}.${nid}`).toEqual(node);
      // The old rules are a subsequence of today's: none dropped, changed or reordered.
      let i = 0;
      for (const rule of nowEntry) if (i < entry.length && JSON.stringify(rule) === JSON.stringify(entry[i])) i++;
      expect(i, `${id}: old entry rules kept in order`).toBe(entry.length);
    }
  });
});
