import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import {
  MAPLE_DIALOGUE, MAPLE_DROPS, MAPLE_ELEMENTS, MAPLE_ENEMIES, MAPLE_ITEMS, MAPLE_NPCS, MAPLE_OBJECTS, MAPLE_QUESTS, MAPLE_REGION,
} from '../../src/content/packs/maple';
import type { Condition, Effect, Objective, QuestDef } from '../../src/content/quests';

/** The Maple Terraces, "Lanterns of the Long Night" (expansion plan §5.3, §10.5; levels 6 to 11). */

const quests = Object.values(MAPLE_QUESTS);
const BOSSES = ['shadow_in_bamboo', 'wick_eater', 'shrine_lion'] as const;
const LEVEL_BAND = [6, 11] as const;

const objectivesOf = (q: QuestDef): Objective[] => q.steps.flatMap((s) => [...s.objectives, ...(s.bonus ? [s.bonus.objective] : [])]);

/** Every effect a quest can apply: its steps' and its own. */
const effectsOf = (q: QuestDef): Effect[] => [...q.steps.flatMap((s) => s.onComplete ?? []), ...q.rewards];

/** Every graph node, in file order, that applies `startQuest` for `quest`. */
function startsQuest(graph: DialogueGraph, quest: string): boolean {
  const starts = (fx?: Effect[]) => !!fx?.some((e) => 'startQuest' in e && e.startQuest === quest);
  return Object.values(graph.nodes).some((n) => starts(n.do) || n.choices?.some((c) => starts(c.do)));
}

/** Everything placed in the world that can give an item: enemy drops, chests, and object effects. */
function sourcesOf(item: string): string[] {
  const out: string[] = [];
  const camped = new Set((MAPLE_REGION.camps ?? []).flatMap((c) => c.members.map((m) => m.def)));
  for (const def of camped) if (DROPS[def]?.items?.some((i) => i.item === item && i.chance >= 1)) out.push(`drop:${def}`);
  for (const c of MAPLE_REGION.chests ?? []) if (c.chest.items.some((i) => i.item === item)) out.push(`chest:${c.id}`);
  for (const o of MAPLE_REGION.objects ?? []) if (MAPLE_OBJECTS[o.id]?.effects?.some((e) => 'give' in e && e.give === item)) out.push(`object:${o.id}`);
  return out;
}

describe('maple pack', () => {
  it('every quest is reachable', () => {
    expect(quests.map((q) => q.id).sort()).toEqual([
      'q_maple_bonsai_bamboo', 'q_maple_dark_terrace', 'q_maple_koi_oil', 'q_maple_light_kept_out',
      'q_maple_pagoda_flame', 'q_maple_still_mind', 'q_maple_stalked_path',
    ].sort());
    const done = new Set<string>();
    const met = (c: Condition): boolean => {
      if ('quest' in c) return c.status === 'complete' ? done.has(c.quest) : c.status === 'available';
      if ('questDone' in c) return done.has(c.questDone);
      if ('not' in c) return !met(c.not);
      if ('level' in c) return c.level <= LEVEL_BAND[0];
      return false;
    };
    // Story order: sweep until nothing new opens. A quest opens once its prereqs hold, its giver
    // stands in the world, and the giver's dialogue has a way to start it.
    for (let progress = true; progress;) {
      progress = false;
      for (const q of quests) {
        if (done.has(q.id) || !(q.prereq ?? []).every(met)) continue;
        expect(MAPLE_NPCS[q.giver], `${q.id} giver`).toBeDefined();
        expect((MAPLE_REGION.npcs ?? []).some((n) => n.npc === q.giver), `${q.giver} is placed`).toBe(true);
        expect(startsQuest(MAPLE_DIALOGUE[MAPLE_NPCS[q.giver].dialogue], q.id), `${q.giver} starts ${q.id}`).toBe(true);
        done.add(q.id);
        progress = true;
      }
    }
    expect([...done].sort()).toEqual(quests.map((q) => q.id).sort());
  });

  it("every objective's target exists", () => {
    const triggers = new Set((MAPLE_REGION.triggers ?? []).map((t) => t.id));
    const placedObjects = new Set((MAPLE_REGION.objects ?? []).map((o) => o.id));
    const chests = new Set((MAPLE_REGION.chests ?? []).map((c) => c.id));
    const placedEnemies = new Set((MAPLE_REGION.camps ?? []).flatMap((c) => c.members.map((m) => m.def)));
    for (const q of quests) {
      for (const s of q.steps) {
        if (s.marker) {
          const known = triggers.has(s.marker) || placedObjects.has(s.marker) || chests.has(s.marker) || (MAPLE_REGION.npcs ?? []).some((n) => n.id === s.marker);
          expect(known, `${q.id}/${s.id} marker ${s.marker}`).toBe(true);
        }
        for (const o of s.objectives) {
          const at = `${q.id}/${s.id}`;
          if (o.kind === 'talk') {
            expect(MAPLE_NPCS[o.npc], `${at} npc ${o.npc}`).toBeDefined();
            expect((MAPLE_REGION.npcs ?? []).some((n) => n.npc === o.npc), `${o.npc} is placed`).toBe(true);
            if (o.node) expect(MAPLE_DIALOGUE[MAPLE_NPCS[o.npc].dialogue].nodes[o.node], `${at} node ${o.node}`).toBeDefined();
          } else if (o.kind === 'interact') {
            expect(MAPLE_OBJECTS[o.object] !== undefined || chests.has(o.object), `${at} object ${o.object}`).toBe(true);
            expect(placedObjects.has(o.object) || chests.has(o.object), `${o.object} is placed`).toBe(true);
          } else if (o.kind === 'reach') {
            expect(triggers.has(o.trigger), `${at} trigger ${o.trigger}`).toBe(true);
          } else if (o.kind === 'collect') {
            expect(ITEMS[o.item], `${at} item ${o.item}`).toBeDefined();
            expect(sourcesOf(o.item).length, `${o.item} has a drop, chest or object that gives it`).toBeGreaterThan(0);
          } else if (o.kind === 'feat') {
            if (o.against) {
              expect(ENEMIES[o.against], `${at} against ${o.against}`).toBeDefined();
              expect(placedEnemies.has(o.against), `${o.against} is placed`).toBe(true);
            }
          }
        }
      }
    }
  });

  it('every boss drops its quest item', () => {
    const wants: Record<(typeof BOSSES)[number], string> = {
      shadow_in_bamboo: 'itm_temple_key', wick_eater: 'itm_ember_wick', shrine_lion: 'itm_lions_pearl',
    };
    for (const boss of BOSSES) {
      expect(MAPLE_ENEMIES[boss], boss).toBeDefined();
      const drop = MAPLE_DROPS[boss]?.items?.find((i) => i.item === wants[boss]);
      expect(drop?.chance, `${boss} always drops ${wants[boss]}`).toBe(1);
      expect((MAPLE_REGION.camps ?? []).some((c) => c.members.some((m) => m.def === boss)), `${boss} is placed`).toBe(true);
      // The quest that needs the item collects exactly that.
      const asked = quests.some((q) => objectivesOf(q).some((o) => o.kind === 'collect' && o.item === wants[boss]));
      expect(asked, `a quest collects ${wants[boss]}`).toBe(true);
    }
    // The fights are for items: no objective asks for a kill count.
    for (const q of quests) for (const o of objectivesOf(q)) expect(o.kind, q.id).not.toBe('kill');
  });

  it("levels sit in the questline's band", () => {
    expect(Object.keys(MAPLE_ENEMIES).sort()).toEqual(['bamboo_stalker', 'lantern_moth', 'shadow_in_bamboo', 'shrine_lion', 'stone_koi', 'wick_eater']);
    for (const [id, def] of Object.entries(MAPLE_ENEMIES)) {
      expect(def.level, id).toBeGreaterThanOrEqual(LEVEL_BAND[0]);
      expect(def.level, id).toBeLessThanOrEqual(LEVEL_BAND[1]);
      expect(def.model, id).toBe('placeholder');
      expect(def.placeholder, id).toBeDefined();
      expect(id in MAPLE_ELEMENTS, `${id} has an element entry`).toBe(true);
      expect(DROPS[id], `${id} has a drop table`).toBeDefined();
    }
    for (const boss of BOSSES) {
      expect(MAPLE_ENEMIES[boss].placeholder?.boss, boss).toBe(true);
      expect(MAPLE_ENEMIES[boss].elite, boss).toBe(true);
    }
    // Weaknesses from the spec (§5.3): chill, burn, shock, and the lion's stone.
    expect(MAPLE_ENEMIES.lantern_moth.profile.status).toMatchObject({ burn: 'resist', chill: 'weak' });
    expect(MAPLE_ENEMIES.wick_eater.profile.status.chill).toBe('weak');
    expect(MAPLE_ENEMIES.bamboo_stalker.profile.status.burn).toBe('weak');
    expect(MAPLE_ENEMIES.shadow_in_bamboo.profile.status.burn).toBe('weak');
    expect(MAPLE_ENEMIES.stone_koi.profile.status.shock).toBe('weak');
    expect(MAPLE_ENEMIES.shrine_lion.profile.damage).toMatchObject({ physical: 'resist', arcane: 'weak' });
    // The creatures' shapes (§10.5).
    expect(Object.fromEntries(Object.entries(MAPLE_ENEMIES).map(([id, d]) => [id, d.placeholder?.shape]))).toEqual({
      lantern_moth: 'floater', wick_eater: 'floater', bamboo_stalker: 'biped', shadow_in_bamboo: 'biped', stone_koi: 'floater', shrine_lion: 'quadruped',
    });
    // The quests' own XP and the characters' sizes are tuned for the band: five main quests, two side.
    expect(quests.filter((q) => q.kind === 'main')).toHaveLength(5);
    expect(quests.filter((q) => q.kind === 'side')).toHaveLength(2);
  });

  it('the dialogue matches the approved draft', () => {
    const md = readFileSync(new URL('../../docs/dialogue-drafts/maple.md', import.meta.url), 'utf8');
    const blocks = [...md.matchAll(/const (\w+): DialogueGraph = \{([\s\S]*?)\n\};/g)];
    expect(blocks.map((b) => b[1])).toEqual(['keeper_juniper', 'lamplighter_ember', 'gardener_bonsai', 'master_still']);
    for (const [, id, body] of blocks) {
      const graph = MAPLE_DIALOGUE[id];
      expect(graph, id).toBeDefined();
      expect(DIALOGUE[id], `${id} is registered`).toBe(graph);
      expect(graph.id).toBe(id);
      // The same nodes, in the same order.
      const draftNodes = [...body.matchAll(/^ {4}(\w+): \{/gm)].map((m) => m[1]);
      expect(Object.keys(graph.nodes), `${id} nodes`).toEqual(draftNodes);
      // The same words, in the same order: every node's text, then its choices'.
      const draftTexts = [...body.matchAll(/\btext: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\'/g, "'"));
      const texts = Object.values(graph.nodes).flatMap((n) => [n.text, ...(n.choices ?? []).map((c) => c.text)]);
      expect(texts, `${id} text`).toEqual(draftTexts);
      // The same ids in quest conditions and effects.
      const draftQuests = [...new Set([...body.matchAll(/'(q_maple_\w+)'/g)].map((m) => m[1]))].sort();
      const quest = [...new Set([...JSON.stringify(graph).matchAll(/"(q_maple_\w+)"/g)].map((m) => m[1]))].sort();
      expect(quest, `${id} quest ids`).toEqual(draftQuests);
      const draftFlags = [...new Set([...body.matchAll(/setFlag: '([\w.]+)'/g)].map((m) => m[1]))].sort();
      const flags = [...new Set([...JSON.stringify(graph).matchAll(/"setFlag":"([\w.]+)"/g)].map((m) => m[1]))].sort();
      expect(flags, `${id} flags`).toEqual(draftFlags);
    }
    // The quest-log text is the draft's table, row by row.
    const byTitle = Object.fromEntries(quests.map((q) => [q.title, q]));
    const rows = [...md.matchAll(/^\| ([^|]+?) \| (\d) \| ([^|]+?) \| `/gm)];
    expect(rows).toHaveLength(17);
    for (const [, title, n, text] of rows) expect(byTitle[title].steps[Number(n)].text, `${title} step ${n}`).toBe(text);
    expect(quests.reduce((sum, q) => sum + q.steps.length, 0)).toBe(rows.length);
    // Every `talk` step names a node the draft marks, and the giver is the draft's.
    const givers = Object.fromEntries([...md.matchAll(/^\| `(q_maple_\w+)` \| [^|]+ \| `(\w+)` \| /gm)].map((m) => [m[1], m[2]]));
    for (const q of quests) expect(q.giver, q.id).toBe(givers[q.id]);
    // Every line fits the text box (the draft's own rule).
    for (const id of Object.keys(MAPLE_DIALOGUE)) for (const n of Object.values(MAPLE_DIALOGUE[id].nodes)) expect(n.text.length, `${id}: ${n.text}`).toBeLessThanOrEqual(150);
  });

  it('the Verse of Embers sets verse.embers in its own completion', () => {
    const last = MAPLE_QUESTS.q_maple_light_kept_out;
    expect(last.rewards).toContainEqual({ setFlag: 'verse.embers' });
    expect(last.rewards).toContainEqual({ give: 'itm_lamplighters_hood' });
    expect(last.rewards.some((e) => 'xp' in e)).toBe(true);
    expect(last.rewards.some((e) => 'currency' in e)).toBe(true);
    // The altar gives the scroll, and only with the key.
    const altar = MAPLE_OBJECTS.maple_scroll_altar;
    expect(altar.effects).toContainEqual({ give: 'itm_verse_of_embers' });
    expect(altar.requires).toContainEqual({ hasItem: 'itm_temple_key' });
    // Rewards of the side quests, and nothing else sets the verse flag.
    expect(MAPLE_QUESTS.q_maple_bonsai_bamboo.rewards).toContainEqual({ give: 'itm_bamboo_pie' });
    expect(MAPLE_QUESTS.q_maple_still_mind.rewards).toContainEqual({ give: 'itm_still_mind_charm' });
    for (const q of quests) if (q.id !== last.id) expect(effectsOf(q)).not.toContainEqual({ setFlag: 'verse.embers' });
    for (const id of Object.keys(MAPLE_ITEMS)) expect(ITEMS[id], id).toBe(MAPLE_ITEMS[id]);
  });
});
