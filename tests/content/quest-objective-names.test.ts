import { describe, expect, it } from 'vitest';
import { registerExpansion } from '../../src/content/expansionRegistry';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { QUESTS } from '../../src/content/quests';
import { objectiveLines } from '../../src/ui/rpgText';

/**
 * Final QA (2026-12-11): the tracker listed "Cache ley sproutvale 1" under the Wizard's Gifts, the
 * id said plainly. A step with several objectives shows a line for each, so a chest, object or NPC
 * there needs a name: the objective's label, else the NPC's or object's own. (A reach trigger's
 * plain id, "Thornwood clearing", is the base game's way and stays.)
 */
registerExpansion();

describe('quest objective names', () => {
  it('every interact or talk line in the tracker names its target in words', () => {
    for (const q of Object.values(QUESTS)) {
      for (const s of q.steps) {
        if (s.objectives.length < 2) continue;
        const lines = objectiveLines(s.objectives, s.objectives.map(() => 0));
        s.objectives.forEach((o, i) => {
          if (o.kind !== 'interact' && o.kind !== 'talk') return;
          const id = o.kind === 'interact' ? o.object : o.npc;
          const named = !!o.label || !!NPCS[id]?.name || !!OBJECTS[id]?.name || id.startsWith('shrine_');
          expect(named, `${q.id}/${s.id}: "${lines[i]?.text}" (${id})`).toBe(true);
        });
      }
    }
  });
});
