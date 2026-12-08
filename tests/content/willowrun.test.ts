import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, DIALOGUE_LINE_LIMIT } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { ENEMY_ELEMENTS } from '../../src/content/elements';
import { ENEMY_SIZES } from '../../src/content/enemyScale';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { AI_STYLES } from '../../src/content/packs/aiStyles';
import {
  WILLOW_DIALOGUE, WILLOW_DROPS, WILLOW_ENEMIES, WILLOW_ITEMS, WILLOW_NPCS, WILLOW_OBJECTS, WILLOW_QUESTS, WILLOW_REGION,
} from '../../src/content/packs/willowrun';
import { QUESTS, type Condition, type Effect, type Objective } from '../../src/content/quests';

const quests = Object.values(WILLOW_QUESTS);
const objectives = quests.flatMap((q) => q.steps.flatMap((s) => s.objectives.map((o) => ({ q: q.id, o }))));
const allEffects = (): Effect[] => [
  ...quests.flatMap((q) => [...q.rewards, ...q.steps.flatMap((s) => s.onComplete ?? [])]),
  ...Object.values(WILLOW_OBJECTS).flatMap((o) => o.effects ?? []),
  ...Object.values(WILLOW_DIALOGUE).flatMap((g) => Object.values(g.nodes).flatMap((n) => [...(n.do ?? []), ...(n.choices ?? []).flatMap((c) => c.do ?? [])])),
];
const camps = WILLOW_REGION.camps ?? [];
const placedIds = (list: { id: string }[] | undefined) => new Set((list ?? []).map((p) => p.id));

describe('the Willowrun pack', () => {
  it('every quest is reachable: its prerequisites can be met in story order, and its giver offers it', () => {
    const done = new Set<string>();
    const met = (c: Condition): boolean => ('quest' in c ? c.status === 'complete' && done.has(c.quest) : false);
    for (let pass = 0; pass < quests.length && done.size < quests.length; pass++) {
      for (const q of quests) if (!done.has(q.id) && (q.prereq ?? []).every(met)) done.add(q.id);
    }
    expect([...done].sort()).toEqual(quests.map((q) => q.id).sort());
    expect(QUESTS.q_willowrun_wilting_season.prereq).toBeUndefined();
    const offered = new Set(allEffects().flatMap((e) => ('startQuest' in e ? [e.startQuest] : [])));
    for (const q of quests) {
      expect(offered.has(q.id), `${q.id} is offered in dialogue`).toBe(true);
      const g = DIALOGUE[NPCS[q.giver].dialogue];
      const offers = Object.values(g.nodes).some((n) => (n.choices ?? []).some((c) => (c.do ?? []).some((e) => 'startQuest' in e && e.startQuest === q.id)));
      expect(offers, `${q.giver} offers ${q.id}`).toBe(true);
    }
  });

  it("every objective's target exists, and something gives each item", () => {
    const triggers = placedIds(WILLOW_REGION.triggers);
    const objectsPlaced = placedIds(WILLOW_REGION.objects);
    const chests = placedIds(WILLOW_REGION.chests);
    const gives = new Set([
      ...allEffects().flatMap((e) => ('give' in e ? [e.give] : [])),
      ...Object.entries(WILLOW_DROPS).flatMap(([id, d]) => (WILLOW_ENEMIES[id] ? (d.items ?? []).map((i) => i.item) : [])),
    ]);
    const placedNpcs = placedIds(WILLOW_REGION.npcs);
    for (const { q, o } of objectives as { q: string; o: Objective }[]) {
      const where = `${q}: ${JSON.stringify(o)}`;
      if (o.kind === 'talk') {
        expect(NPCS[o.npc], where).toBeDefined();
        expect(placedNpcs.has(o.npc), where).toBe(true);
        if (o.node) expect(DIALOGUE[NPCS[o.npc].dialogue].nodes[o.node], where).toBeDefined();
      } else if (o.kind === 'reach') expect(triggers.has(o.trigger), where).toBe(true);
      else if (o.kind === 'interact') {
        const ok = objectsPlaced.has(o.object) ? !!OBJECTS[o.object] : chests.has(o.object);
        expect(ok, where).toBe(true);
      } else if (o.kind === 'collect') {
        expect(ITEMS[o.item], where).toBeDefined();
        expect(gives.has(o.item), `${where} is given by a drop, object or reward`).toBe(true);
      }
    }
    for (const q of quests) for (const s of q.steps) {
      if (s.marker) expect([...triggers, ...objectsPlaced, ...chests, ...placedNpcs], `${q.id}/${s.id} marker`).toContain(s.marker);
    }
    for (const id of Object.keys(WILLOW_OBJECTS)) expect(objectsPlaced.has(id), `${id} is placed`).toBe(true);
    for (const c of camps) for (const m of c.members) expect(ENEMIES[m.def], `${c.id}: ${m.def}`).toBeDefined();
    for (const id of Object.keys(WILLOW_ITEMS)) expect(ITEMS[id]).toBe(WILLOW_ITEMS[id]);
  });

  it('every boss drops its quest item, and has its camp, size and style', () => {
    const bosses = Object.values(WILLOW_ENEMIES).filter((e) => e.placeholder?.boss);
    expect(bosses.map((b) => b.id).sort()).toEqual(['hare_king', 'hollow_scarecrow', 'old_mudgut']);
    const wanted = { hollow_scarecrow: 'itm_caged_lightning', old_mudgut: 'itm_weir_key', hare_king: 'itm_storm_spark_jar' } as Record<string, string>;
    const collected = new Set(objectives.flatMap(({ o }) => (o.kind === 'collect' ? [o.item] : [])));
    for (const b of bosses) {
      const item = DROPS[b.id].items?.find((i) => i.item === wanted[b.id]);
      expect(item?.chance, `${b.id} drops ${wanted[b.id]}`).toBe(1);
      expect(collected.has(wanted[b.id])).toBe(true);
      expect(camps.some((c) => c.members.some((m) => m.def === b.id && m.unique === b.id)), `${b.id} has a unique camp`).toBe(true);
      expect(ENEMY_SIZES[b.id], `${b.id} size`).toBe(1.5);
      expect(b.elite).toBe(true);
    }
    for (const e of Object.values(WILLOW_ENEMIES)) {
      expect(e.model, e.id).toBe('placeholder');
      expect(e.placeholder, e.id).toBeDefined();
      expect(e.moves.length, e.id).toBeGreaterThan(0);
      expect(ENEMY_ELEMENTS, e.id).toHaveProperty(e.id);
      expect(AI_STYLES[e.id], e.id).toBeDefined();
      // Elites and bosses are grown by enemyScale.ts, so the registry holds a scaled copy.
      expect(ENEMIES[e.id].id).toBe(e.id);
      expect(DROPS[e.id], e.id).toBeDefined();
    }
    expect(WILLOW_ENEMIES.spark_hare.placeholder?.dream).toBe(true);
  });

  it("levels sit in the questline's band (8 to 13)", () => {
    for (const e of Object.values(WILLOW_ENEMIES)) {
      expect(e.level, e.id).toBeGreaterThanOrEqual(8);
      expect(e.level, e.id).toBeLessThanOrEqual(13);
    }
  });

  it('the dialogue matches the approved draft', () => {
    const md = readFileSync(new URL('../../docs/dialogue-drafts/willowrun.md', import.meta.url), 'utf8');
    const drafted: Record<string, string[]> = {};
    for (const block of md.matchAll(/```ts\n([\s\S]*?)```/g)) {
      const graph = /^(\w+): \{/m.exec(block[1])![1];
      const nodes = block[1].split('  nodes: {')[1];
      drafted[graph] = [...nodes.matchAll(/^ {4}(\w+): \{/gm)].map((m) => m[1]);
    }
    expect(Object.keys(WILLOW_DIALOGUE).sort()).toEqual(Object.keys(drafted).sort());
    for (const [graph, ids] of Object.entries(drafted)) {
      expect(Object.keys(WILLOW_DIALOGUE[graph].nodes), graph).toEqual(ids);
      for (const [id, n] of Object.entries(WILLOW_DIALOGUE[graph].nodes)) expect(n.text.length, `${graph}.${id}`).toBeLessThanOrEqual(DIALOGUE_LINE_LIMIT);
      expect(DIALOGUE[graph]).toBe(WILLOW_DIALOGUE[graph]);
    }
    // The talk targets the draft names.
    expect(WILLOW_DIALOGUE.doctor_sprig.nodes.wilting_report).toBeDefined();
    expect(WILLOW_DIALOGUE.doctor_sprig.nodes.samples_done).toBeDefined();
    for (const id of Object.keys(WILLOW_NPCS)) expect(WILLOW_DIALOGUE[id], id).toBeDefined();
  });

  it('the Verse of Storms quest sets verse.storms itself, with its rewards', () => {
    const q = QUESTS.q_willowrun_first_storm;
    expect(q.rewards).toContainEqual({ setFlag: 'verse.storms' });
    expect(q.rewards).toContainEqual({ give: 'itm_verse_of_storms' });
    expect(q.rewards).toContainEqual({ give: 'itm_ferns_rain_shawl' });
    expect(QUESTS.q_willowrun_bos_flock.rewards).toContainEqual({ give: 'itm_wool_charm' });
  });
});
