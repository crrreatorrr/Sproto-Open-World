import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';
import { DREAM_KEY_SHRINES, DREAMCATCHER, LUCIDITY_BONUS, LUCIDITY_BONUS_FLAG, LUCIDITY_START, maxLucidity } from '../../src/content/dream';
import { ENEMY_ELEMENTS } from '../../src/content/elements';
import { ENEMIES } from '../../src/content/enemies';
import { ENEMY_SIZES } from '../../src/content/enemyScale';
import { EXPANSION_CONTENT } from '../../src/content/expansionRegistry';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { AI_STYLES } from '../../src/content/packs/aiStyles';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import {
  DREAM_AI_STYLES, DREAM_DIALOGUE, DREAM_DIALOGUE_PATCHES, DREAM_DROPS, DREAM_ELEMENTS, DREAM_ENEMIES, DREAM_OBJECTS, DREAM_QUEST_IDS,
  DREAM_QUESTS, DREAM_REGION, DREAM_SIZES, ECHO_PIT_SHRINE,
} from '../../src/content/packs/dreamersPath';
import { DREAMGATE_OPEN_FLAG } from '../../src/content/packs/rootdeep';
import { SHRINE_TITLES } from '../../src/content/packs/shrines';
import { QUESTS, type Condition, type Effect } from '../../src/content/quests';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';

/**
 * Act One, The Dreamer's Path (implementation plan C1.2–C1.3, §6 pattern): every quest reachable,
 * every objective's target real, every boss dropping its quest item, levels in 5–10, and the dialogue
 * the draft's (docs/dialogue-drafts/dreamersPath.md).
 */

const quests = DREAM_QUEST_IDS.map((id) => DREAM_QUESTS[id]);
const all = <K extends 'npcs' | 'shrines' | 'chests' | 'objects' | 'triggers' | 'enemies' | 'camps'>(k: K) => [...WORLD_CONTENT[k], ...EXPANSION_CONTENT[k]];
const triggers = new Set(all('triggers').map((t) => t.id));
const shrines = new Set(all('shrines').map((s) => s.id));
const placedObjects = new Set([...all('objects'), ...all('chests')].map((o) => o.id));
const placedNpcs = new Set(all('npcs').map((n) => n.npc));
const effectsOfQuest = (q: (typeof quests)[number]): Effect[] => [...q.steps.flatMap((s) => s.onComplete ?? []), ...q.rewards];
const questDoneIn = (c: Condition): string | null => ('questDone' in c ? c.questDone : null);
const collected = new Set(quests.flatMap((q) => q.steps.flatMap((s) => s.objectives.flatMap((o) => (o.kind === 'collect' ? [o.item] : [])))));
/** Every effect anywhere in a graph's nodes and choices. */
const graphEffects = (g: Pick<DialogueGraph, 'nodes'>): Effect[] =>
  Object.values(g.nodes).flatMap((n) => [...(n.do ?? []), ...(n.choices ?? []).flatMap((c) => c.do ?? [])]);

describe("the Dreamer's Path pack", () => {
  it('every quest is reachable, in story order', () => {
    // Act One opens after Wake Up, Sproto and Pest Control (and level 5); each act after needs the one before.
    expect(DREAM_QUESTS.q_restless_nights.prereq).toEqual([{ questDone: 'q_wake_up' }, { questDone: 'q_pest_control' }, { level: 5 }]);
    const done = new Set<string>(['q_wake_up', 'q_pest_control']);
    for (const q of quests) {
      const needs = (q.prereq ?? []).map(questDoneIn).filter((id): id is string => id !== null);
      for (const id of needs) expect(done.has(id), `${q.id} needs ${id}, done earlier`).toBe(true);
      done.add(q.id);
    }
    expect(quests.slice(1).map((q) => q.prereq)).toEqual(quests.slice(0, -1).map((q) => [{ questDone: q.id }]));
    // Each is handed over by its giver's dialogue (after the patches are in), and the giver stands in the world.
    for (const q of quests) {
      expect(QUESTS[q.id]).toBe(q);
      const graph = DIALOGUE[NPCS[q.giver].dialogue];
      expect(graphEffects(graph).some((e) => 'startQuest' in e && e.startQuest === q.id), `${q.giver} starts ${q.id}`).toBe(true);
      expect(placedNpcs.has(q.giver), `${q.giver} is placed`).toBe(true);
    }
    // Every quest that ends in an item a step asks for says where to look.
    expect(QUESTS.q_restless_nights.clue).toBeTruthy();
  });

  it("every objective's target exists", () => {
    const fromChest = (item: string) => all('chests').some((c) => c.chest.items.some((i) => i.item === item));
    const fromDrop = (item: string) => Object.entries(DREAM_DROPS).some(([enemy, t]) => (t.items ?? []).some((i) => i.item === item) && all('enemies').some((e) => e.def === enemy));
    for (const q of quests) {
      for (const s of q.steps) {
        const where = `${q.id}/${s.id}`;
        for (const o of s.objectives) {
          if (o.kind === 'talk') {
            // A talk is with a placed character, or with a reality-check object read in a dream.
            const dialogue = NPCS[o.npc]?.dialogue ?? (OBJECTS[o.npc]?.dreamNode ? o.npc : undefined);
            expect(dialogue, where).toBeDefined();
            expect(placedNpcs.has(o.npc) || placedObjects.has(o.npc), `${where} placed ${o.npc}`).toBe(true);
            if (o.node) expect(DIALOGUE[dialogue!].nodes[o.node], `${where} node ${o.node}`).toBeDefined();
          } else if (o.kind === 'reach') {
            expect(triggers.has(o.trigger), `${where} trigger ${o.trigger}`).toBe(true);
          } else if (o.kind === 'interact') {
            expect(OBJECTS[o.object], where).toBeDefined();
            expect(placedObjects.has(o.object), `${where} placed ${o.object}`).toBe(true);
          } else if (o.kind === 'collect') {
            expect(ITEMS[o.item], where).toBeDefined();
            expect(fromChest(o.item) || fromDrop(o.item), `${where}: something gives ${o.item}`).toBe(true);
          } else if (o.kind === 'sleep') {
            expect(shrines.has(o.shrine), `${where} shrine ${o.shrine}`).toBe(true);
          } else {
            throw new Error(`${where}: ${o.kind} objective`);
          }
        }
        if (s.marker) expect(triggers.has(s.marker) || placedObjects.has(s.marker) || placedNpcs.has(s.marker) || shrines.has(s.marker) || all('enemies').some((e) => e.id === s.marker) || s.marker === 'pacha_dreamgate', `${where} marker ${s.marker}`).toBe(true);
      }
      for (const e of effectsOfQuest(q)) if ('give' in e) expect(ITEMS[e.give], `${q.id} gives ${e.give}`).toBeDefined();
    }
    for (const o of Object.values(DREAM_OBJECTS)) expect(OBJECTS[o.id]).toBe(o);
    // A1 hands over the dream layer's own Dreamcatcher; A3 its +30 lucidity.
    expect(DREAM_QUESTS.q_restless_nights.rewards).toContainEqual({ give: DREAMCATCHER });
    expect(DREAM_QUESTS.q_holding_on.rewards).toContainEqual({ setFlag: LUCIDITY_BONUS_FLAG });
    expect(maxLucidity({})).toBe(LUCIDITY_START);
    expect(maxLucidity({ [LUCIDITY_BONUS_FLAG]: 1 })).toBe(LUCIDITY_START + LUCIDITY_BONUS);
    // The Deep Door opens the Dreamgate (rootdeep.ts): its gate step sets act1.done, and so does its reward.
    const deep = DREAM_QUESTS.q_deep_door;
    expect(deep.steps.find((s) => s.id === 'gate')?.onComplete).toEqual([{ setFlag: DREAMGATE_OPEN_FLAG }]);
    expect(deep.rewards).toContainEqual({ setFlag: DREAMGATE_OPEN_FLAG });
    expect(DREAMGATE_OPEN_FLAG).toBe('act1.done');
    // Nothing else sets it: not another quest, not a line of dialogue.
    for (const q of Object.values(QUESTS)) if (q.id !== deep.id) expect(effectsOfQuest(q), q.id).not.toContainEqual({ setFlag: DREAMGATE_OPEN_FLAG });
    for (const g of Object.values(DIALOGUE)) expect(graphEffects(g), g.id).not.toContainEqual({ setFlag: DREAMGATE_OPEN_FLAG });
    // The Echo Pit shrine is the one place below ground you can dream, and only with the incense.
    expect(DREAM_KEY_SHRINES[ECHO_PIT_SHRINE]).toBe('itm_dream_incense');
    expect(SHRINE_TITLES[ECHO_PIT_SHRINE]).toBe('Echo Pit Shrine');
    expect(collected.has('itm_dream_incense')).toBe(true);
  });

  it('a quest item is never given by a one-use object (a full bag would lose it), only by a chest or a drop', () => {
    for (const o of Object.values(DREAM_OBJECTS)) {
      for (const e of o.effects ?? []) if ('give' in e) expect(collected.has(e.give), `${o.id} gives ${e.give}, which a step asks for`).toBe(false);
    }
    for (const item of collected) expect(all('chests').some((c) => c.chest.items.some((i) => i.item === item)) || Object.values(DREAM_DROPS).some((t) => t.items?.some((i) => i.item === item)), item).toBe(true);
  });

  it('every boss drops its quest item', () => {
    const bosses = Object.values(DREAM_ENEMIES).filter((d) => d.placeholder?.boss);
    expect(bosses.map((b) => b.id)).toEqual(['great_fadeling']);
    for (const boss of bosses) {
      expect(collected.has('itm_lucid_shard')).toBe(true);
      expect(DROPS[boss.id]).toBe(DREAM_DROPS[boss.id]);
      expect(DROPS[boss.id].items).toContainEqual({ item: 'itm_lucid_shard', chance: 1 });
      expect(boss.elite, boss.id).toBe(true);
      expect(boss.boss, `${boss.id} has no boss brain`).toBeUndefined();
      // It stands on its own in the dream and comes back, so a felled boss never leaves the quest without its shard.
      const placed = (DREAM_REGION.enemies ?? []).filter((e) => e.def === boss.id);
      expect(placed).toHaveLength(1);
      expect(placed[0].layer).toBe('dream');
      expect(boss.respawnTicks ?? 0).toBeGreaterThan(0);
    }
    // No quest hands out skill points, and every fight is for an item, never a count.
    for (const q of quests) {
      expect(effectsOfQuest(q).some((e) => 'skillPoints' in e || 'spawnUnique' in e), q.id).toBe(false);
      for (const s of q.steps) for (const o of s.objectives) expect(o.kind, `${q.id}/${s.id}`).not.toBe('kill');
    }
  });

  it("levels sit in Act One's band (5-10); every creature is a placeholder with its element, AI style and size", () => {
    expect(Object.keys(DREAM_ENEMIES).sort()).toEqual(['fadeling', 'great_fadeling', 'sleepwalker_grub']);
    for (const d of Object.values(DREAM_ENEMIES)) {
      expect(d.level, d.id).toBeGreaterThanOrEqual(5);
      expect(d.level, d.id).toBeLessThanOrEqual(10);
      expect(ENEMIES[d.id], d.id).toBeDefined();
      expect(d.model, d.id).toBe('placeholder');
      expect(d.placeholder, d.id).toBeDefined();
      expect(d.id in DREAM_ELEMENTS, `${d.id} element`).toBe(true);
      expect(ENEMY_ELEMENTS[d.id]).toBe(DREAM_ELEMENTS[d.id]);
      expect(DREAM_AI_STYLES[d.id], `${d.id} AI style`).toBeDefined();
      expect(AI_STYLES[d.id]).toBe(AI_STYLES[DREAM_AI_STYLES[d.id]]);
      if (d.elite || d.placeholder?.boss) {
        expect(DREAM_SIZES[d.id], `${d.id} size`).toBeGreaterThan(1);
        expect(ENEMY_SIZES[d.id]).toBe(DREAM_SIZES[d.id]);
      }
    }
    // The dream's creatures touch the mind: a Fadeling's touch takes lucidity, a grub's bite stamina.
    expect(DREAM_ENEMIES.fadeling.moves.every((m) => (m.lucidity ?? 0) > 0)).toBe(true);
    expect(DREAM_ENEMIES.great_fadeling.moves.every((m) => (m.lucidity ?? 0) > 0)).toBe(true);
    expect(DREAM_ENEMIES.sleepwalker_grub.moves.some((m) => (m.drowsy ?? 0) > 0)).toBe(true);
    // Fadelings live only in the dream; the grubs are awake, in the Echo Pit.
    for (const e of DREAM_REGION.enemies ?? []) expect(e.layer, e.id).toBe('dream');
    for (const q of quests) expect(effectsOfQuest(q).reduce((n, e) => n + ('xp' in e ? e.xp : 0), 0), q.id).toBeGreaterThan(0);
  });

  it('the dialogue matches the draft', () => {
    const md = readFileSync('docs/dialogue-drafts/dreamersPath.md', 'utf8');
    const blocks = [...md.matchAll(/^export const (\w+): DialogueGraph = (\{[\s\S]*?^\});$/gm)];
    const draft: Record<string, DialogueGraph> = {};
    for (const [, name, body] of blocks) draft[name] = new Function(`return (${body});`)() as DialogueGraph;
    expect(Object.keys(draft).sort()).toEqual(
      ['COLLECTOR_PEPE_DREAMERS_PATH', 'ELDER_PEPE_DREAMERS_PATH', 'GRANNY_NOD', 'PROP_SIGNPOST_DREAM', 'VOICE_IN_DREAM', 'WEAVER_TANSY_DREAMERS_PATH'],
    );
    // New characters: whole graphs, as drafted.
    // A later pack's patches (Pacha's "The Last Verse") add to Granny Nod in place: leave them out.
    const later = EXPANSION_PACKS.filter((p) => p.id !== 'dreamersPath').flatMap((p) => p.dialoguePatches ?? []).filter((p) => p.graph === 'granny_nod');
    const granny = DREAM_DIALOGUE.granny_nod;
    expect({
      ...granny,
      entry: granny.entry.filter((r) => !later.some((p) => p.entry.includes(r))),
      nodes: Object.fromEntries(Object.entries(granny.nodes).filter(([id]) => !later.some((p) => id in p.nodes))),
    }).toEqual(draft.GRANNY_NOD);
    expect(DREAM_DIALOGUE.voice_in_dream).toEqual(draft.VOICE_IN_DREAM);
    expect(DREAM_DIALOGUE.prop_signpost_dream).toEqual(draft.PROP_SIGNPOST_DREAM);
    for (const id of Object.keys(DREAM_DIALOGUE)) expect(DIALOGUE[id]).toBe(DREAM_DIALOGUE[id]);

    // Old characters: the drafted nodes added, the drafted rules spliced in with only `not` guards appended.
    const additions: Record<string, DialogueGraph> = { elder_pepe: draft.ELDER_PEPE_DREAMERS_PATH, collector_pepe: draft.COLLECTOR_PEPE_DREAMERS_PATH, weaver_tansy: draft.WEAVER_TANSY_DREAMERS_PATH };
    expect(DREAM_DIALOGUE_PATCHES.map((p) => p.graph).sort()).toEqual(Object.keys(additions).sort());
    for (const patch of DREAM_DIALOGUE_PATCHES) {
      const want = additions[patch.graph];
      expect(patch.nodes, patch.graph).toEqual(want.nodes);
      expect(patch.entry.map((r) => r.node), patch.graph).toEqual(want.entry.map((r) => r.node));
      patch.entry.forEach((rule, i) => {
        const drafted = want.entry[i].if ?? [];
        expect(rule.if?.slice(0, drafted.length), `${patch.graph} rule ${i}`).toEqual(drafted);
        for (const guard of rule.if?.slice(drafted.length) ?? []) expect('not' in guard, `${patch.graph} rule ${i} guard`).toBe(true);
      });
      // In the live graph: every new node, and the new rules just before `before`, in order.
      const graph = DIALOGUE[patch.graph];
      for (const [nid, node] of Object.entries(patch.nodes)) expect(graph.nodes[nid]).toBe(node);
      const at = graph.entry.findIndex((r) => r.node === patch.before);
      expect(graph.entry.slice(at - patch.entry.length, at)).toEqual(patch.entry);
    }

    // Every rule and choice leads to a node that exists, and every line fits the box.
    for (const id of [...Object.keys(DREAM_DIALOGUE), ...DREAM_DIALOGUE_PATCHES.map((p) => p.graph)]) {
      const g = DIALOGUE[id];
      for (const r of g.entry) expect(g.nodes[r.node], `${id} entry ${r.node}`).toBeDefined();
      for (const [nid, n] of Object.entries(g.nodes)) {
        expect(n.text.length, `${id}.${nid}`).toBeLessThanOrEqual(150);
        if (n.next) expect(g.nodes[n.next], `${id}.${nid} -> ${n.next}`).toBeDefined();
        for (const c of n.choices ?? []) if (c.next) expect(g.nodes[c.next], `${id}.${nid} -> ${c.next}`).toBeDefined();
      }
    }
  });
});
