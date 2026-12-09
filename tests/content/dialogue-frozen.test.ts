import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';

/**
 * Expansion rule (spec §5.5): today's quests change only where you collect things, never what anyone
 * says. The fixture is the DIALOGUE table as it was on e7fa028; a new graph may be added, an old one
 * may not change.
 */
const FROZEN: Record<string, DialogueGraph> = JSON.parse(readFileSync('tests/content/fixtures/dialogue-e7fa028.json', 'utf8'));

describe('dialogue frozen at e7fa028', () => {
  it('dialogue is unchanged', () => {
    expect(Object.keys(FROZEN).length).toBeGreaterThan(0);
    for (const [id, graph] of Object.entries(FROZEN)) expect(DIALOGUE[id], id).toEqual(graph);
  });
});
