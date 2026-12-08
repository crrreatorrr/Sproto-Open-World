import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { DIALOGUE } from '../../src/content/dialogue';
import { DROPS } from '../../src/content/loot';
import { ITEMS } from '../../src/content/items';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import {
  FROST_DIALOGUE, FROST_DROPS, FROST_ENEMIES, FROST_NPCS, FROST_OBJECTS, FROST_QUESTS, FROST_REGION, VERSE_FROST_FLAG,
} from '../../src/content/packs/frostspine';
import { QUESTS, type Condition, type Effect } from '../../src/content/quests';
import { regionAt } from '../../src/content/world/regions';

const quests = Object.values(FROST_QUESTS);
const camps = FROST_REGION.camps ?? [];
const triggers = new Set((FROST_REGION.triggers ?? []).map((t) => t.id));
const placedObjects = new Set((FROST_REGION.objects ?? []).map((o) => o.id));
const placedNpcs = new Set((FROST_REGION.npcs ?? []).map((n) => n.npc));
const placedDefs = new Set(camps.flatMap((c) => c.members.map((m) => m.def)));

/** Every effect a quest, a step or an object can run. */
const effectsOfQuest = (q: (typeof quests)[number]): Effect[] => [...q.steps.flatMap((s) => s.onComplete ?? []), ...q.rewards];
const questDoneIn = (c: Condition): string | null => ('questDone' in c ? c.questDone : null);

describe('the Frostspine pack', () => {
  it('every quest is reachable', () => {
    const done = new Set<string>();
    for (let pass = 0; pass < quests.length + 1; pass++) {
      for (const q of quests) {
        if ((q.prereq ?? []).every((c) => { const id = questDoneIn(c); return id !== null && done.has(id); })) done.add(q.id);
      }
    }
    expect([...done].sort()).toEqual(quests.map((q) => q.id).sort());
    // Each is handed over by its giver's dialogue, and the giver stands in the world.
    for (const q of quests) {
      const graph = FROST_DIALOGUE[FROST_NPCS[q.giver].dialogue];
      const starts = Object.values(graph.nodes).some((n) => [...(n.do ?? []), ...(n.choices ?? []).flatMap((c) => c.do ?? [])].some((e) => 'startQuest' in e && e.startQuest === q.id));
      expect(starts, `${q.giver} starts ${q.id}`).toBe(true);
      expect(placedNpcs.has(q.giver), `${q.giver} is placed`).toBe(true);
    }
    // The pack's quests reach the shared registry untouched.
    for (const q of quests) expect(QUESTS[q.id]).toBe(q);
  });

  it("every objective's target exists", () => {
    // What the player can hold by a step: gifts from objects, effects and boss drops.
    const droppedBy = (item: string) => Object.entries(FROST_DROPS).some(([enemy, t]) => placedDefs.has(enemy) && (t.items ?? []).some((i) => i.item === item));
    const givenByObject = (item: string) => Object.values(FROST_OBJECTS).some((o) => placedObjects.has(o.id) && (o.effects ?? []).some((e) => 'give' in e && e.give === item));
    for (const q of quests) {
      for (const s of q.steps) {
        for (const o of s.objectives) {
          const where = `${q.id}/${s.id}`;
          if (o.kind === 'talk') {
            expect(NPCS[o.npc], where).toBeDefined();
            expect(placedNpcs.has(o.npc), where).toBe(true);
            const graph = DIALOGUE[NPCS[o.npc].dialogue];
            if (o.node) expect(graph.nodes[o.node], `${where} node ${o.node}`).toBeDefined();
          } else if (o.kind === 'reach') {
            expect(triggers.has(o.trigger), `${where} trigger ${o.trigger}`).toBe(true);
          } else if (o.kind === 'interact') {
            expect(OBJECTS[o.object], where).toBeDefined();
            expect(placedObjects.has(o.object), `${where} placed ${o.object}`).toBe(true);
          } else if (o.kind === 'collect') {
            expect(ITEMS[o.item], where).toBeDefined();
            expect(droppedBy(o.item) || givenByObject(o.item), `${where}: something gives ${o.item}`).toBe(true);
          }
        }
        if (s.marker) expect(triggers.has(s.marker) || placedObjects.has(s.marker) || placedNpcs.has(s.marker) || camps.some((c) => c.id === s.marker), `${q.id}/${s.id} marker ${s.marker}`).toBe(true);
      }
      for (const e of effectsOfQuest(q)) if ('give' in e) expect(ITEMS[e.give], `${q.id} gives ${e.give}`).toBeDefined();
    }
    for (const o of Object.values(FROST_OBJECTS)) expect(OBJECTS[o.id]).toBe(o);
    // The Verse of Frost is the quest's own completion, and nothing in the dialogue sets it.
    expect(FROST_QUESTS.q_frost_the_frozen_song.rewards).toContainEqual({ setFlag: VERSE_FROST_FLAG });
    for (const g of Object.values(FROST_DIALOGUE)) {
      for (const n of Object.values(g.nodes)) {
        for (const e of [...(n.do ?? []), ...(n.choices ?? []).flatMap((c) => c.do ?? [])]) expect(e, `${g.id} sets the verse`).not.toEqual({ setFlag: VERSE_FROST_FLAG });
      }
    }
  });

  it('every boss drops its quest item', () => {
    const bosses = Object.values(FROST_ENEMIES).filter((d) => d.boss);
    expect(bosses.map((b) => b.id).sort()).toEqual(['choir_wraith', 'old_hoarfrost']);
    const collected = new Set(quests.flatMap((q) => q.steps.flatMap((s) => s.objectives.flatMap((o) => (o.kind === 'collect' ? [o.item] : [])))));
    const expected: Record<string, string> = { choir_wraith: 'itm_frozen_locket', old_hoarfrost: 'itm_heart_of_hoarfrost' };
    for (const boss of bosses) {
      const item = expected[boss.id];
      expect(collected.has(item), `${item} is asked for`).toBe(true);
      expect(DROPS[boss.id]).toBe(FROST_DROPS[boss.id]);
      expect(DROPS[boss.id].items).toContainEqual({ item, chance: 1 });
      const member = camps.flatMap((c) => c.members).find((m) => m.def === boss.id);
      expect(member?.unique, `${boss.id} is a placed unique`).toBe(boss.id);
      // It sleeps until the quest's `spawnUnique` wakes it.
      expect(boss.boss!.wakeFlag).toBe(`unique:${boss.id}`);
      expect(quests.some((q) => effectsOfQuest(q).some((e) => 'spawnUnique' in e && e.spawnUnique === boss.id))).toBe(true);
    }
    // Quest fights are for an item, never a count.
    for (const q of quests) for (const s of q.steps) for (const o of s.objectives) expect(o.kind).not.toBe('kill');
  });

  it("levels sit in the questline's band (10-15)", () => {
    for (const d of Object.values(FROST_ENEMIES)) {
      expect(d.level, d.id).toBeGreaterThanOrEqual(10);
      expect(d.level, d.id).toBeLessThanOrEqual(15);
      expect(ENEMIES[d.id], d.id).toBeDefined();
      expect(d.model, d.id).toBe('placeholder');
      expect(d.placeholder, d.id).toBeDefined();
    }
    // Every camp stands inside the Frostspine.
    for (const c of camps) expect(regionAt(c.pos[0], c.pos[2]).id, c.id).toBe('mountains');
    for (const t of FROST_REGION.triggers ?? []) expect(regionAt(t.pos[0], t.pos[2]).id, t.id).toBe('mountains');
    for (const q of quests) {
      const xp = effectsOfQuest(q).reduce((n, e) => n + ('xp' in e ? e.xp : 0), 0);
      expect(xp, q.id).toBeGreaterThan(0);
    }
  });

  it('the dialogue matches the approved draft', () => {
    const md = readFileSync('docs/dialogue-drafts/frostspine.md', 'utf8');
    const draft: Record<string, string[]> = {};
    let graph = '';
    for (const line of md.split('\n')) {
      const g = /^const (\w+): DialogueGraph = \{$/.exec(line);
      if (g) { graph = g[1]; draft[graph] = []; continue; }
      const n = /^ {4}(\w+): \{$/.exec(line);
      if (n && graph) draft[graph].push(n[1]);
    }
    expect(Object.keys(draft).sort()).toEqual(Object.keys(FROST_DIALOGUE).sort());
    for (const [id, nodes] of Object.entries(draft)) {
      expect(Object.keys(FROST_DIALOGUE[id].nodes).sort(), id).toEqual([...nodes].sort());
      expect(DIALOGUE[id], id).toBe(FROST_DIALOGUE[id]);
    }
    // Every entry rule and choice leads to a node that exists, and every line fits the box.
    for (const g of Object.values(FROST_DIALOGUE)) {
      for (const r of g.entry) expect(g.nodes[r.node], `${g.id} entry ${r.node}`).toBeDefined();
      for (const [nid, n] of Object.entries(g.nodes)) {
        expect(n.text.length, `${g.id}.${nid}`).toBeLessThanOrEqual(150);
        if (n.next) expect(g.nodes[n.next], `${g.id}.${nid} -> ${n.next}`).toBeDefined();
        for (const c of n.choices ?? []) if (c.next) expect(g.nodes[c.next], `${g.id}.${nid} -> ${c.next}`).toBeDefined();
      }
    }
  });
});
