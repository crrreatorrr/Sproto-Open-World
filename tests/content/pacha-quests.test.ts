import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { inPacha } from '../../src/content/mastery';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { GIFTS } from '../../src/content/packs/pacha/gifts';
import { HEARTWOOD_RANK, PACHA_QUEST_DEFS, TRIAL_RANK } from '../../src/content/packs/pacha/quests';
import { RANKS, masteryTrial, rankConstruct, rankSigil } from '../../src/content/packs/pacha/ranks';
import { HUNTS, PACHA_TRIALS, PACHA_TRIAL_REGION, bridgeKnot, trialObjects } from '../../src/content/packs/pacha/trials';
import { GRAND_WIZARD_DIALOGUE, PACHA_WIZARD_PATCHES, WIZARD } from '../../src/content/packs/pacha/wizard';
import { QUESTS, type Condition, type Effect } from '../../src/content/quests';
import { WORLD_CONTENT as C } from '../../src/content/world/worldContent';
import { unpatched } from './unpatched';

/**
 * Act Two, the trials and the Grand Wizard's side quests (expansion plan §6.10, implementation plan
 * P5): every quest reachable, every objective's target real, every fight dropping what its step
 * asks for, the trials opening at Mastery 2 to 5 with their verses and the Heartwood at 6, no kill
 * counts, and the dialogue the draft's (docs/dialogue-drafts/pacha.md).
 */

const quests = Object.values(PACHA_QUEST_DEFS);
const placed = new Map<string, readonly number[]>(
  [...C.triggers, ...C.npcs, ...C.chests, ...(C.objects ?? []), ...C.shrines].map((p) => [p.id, p.pos]),
);

/** Every effect a quest, its steps, its giver's dialogue or an object can apply. */
function allEffects(): Effect[] {
  const out: Effect[] = [];
  for (const q of Object.values(QUESTS)) {
    out.push(...q.rewards);
    for (const s of q.steps) out.push(...(s.onComplete ?? []));
  }
  for (const g of Object.values(DIALOGUE)) {
    for (const n of Object.values(g.nodes)) {
      out.push(...(n.do ?? []));
      for (const c of n.choices ?? []) out.push(...(c.do ?? []));
    }
  }
  for (const o of Object.values(OBJECTS)) out.push(...(o.effects ?? []));
  return out;
}
const effects = allEffects();
const flagsSet = new Set(effects.flatMap((e) => ('setFlag' in e ? [e.setFlag] : 'spawnUnique' in e ? [`unique:${e.spawnUnique}`] : 'openGate' in e ? [`gate:${e.openGate}`] : [])));

/** Where an item can come from: a drop table, a chest, a quest reward or a dialogue gift. */
const sources = (item: string) => [
  ...Object.entries(DROPS).filter(([, d]) => d.items?.some((i) => i.item === item)).map(([id]) => `drop:${id}`),
  ...C.chests.filter((c) => c.chest.items.some((i) => i.item === item)).map((c) => `chest:${c.id}`),
  ...effects.filter((e) => 'give' in e && e.give === item).map(() => 'give'),
];

describe('Act Two and the trials (P5a)', () => {
  it('has the nine main quests, Lucid Hunts and the eight Mastery Trials, registered', () => {
    const main = ['q_waking_in_pacha', 'q_ropes_of_magic', 'q_wizards_gifts', 'q_trial_embers', 'q_trial_frost', 'q_trial_storms', 'q_trial_bells', 'q_the_unsung', 'q_last_verse'];
    expect(quests.filter((q) => q.kind === 'main').map((q) => q.id)).toEqual(main);
    expect(quests.filter((q) => q.kind === 'side').map((q) => q.id)).toEqual(['q_lucid_hunts', ...RANKS.map(masteryTrial)]);
    for (const q of quests) expect(QUESTS[q.id]).toBe(q);
  });

  it('never asks for a number of kills', () => {
    for (const q of quests) for (const s of q.steps) for (const o of s.objectives) expect(o.kind, `${q.id}/${s.id}`).not.toBe('kill');
  });

  it('every quest is reachable: its prerequisites are quests, items and flags the game can give', () => {
    const check = (c: Condition, where: string): void => {
      if ('not' in c) return check(c.not, where);
      if ('questDone' in c) expect(QUESTS[c.questDone], where).toBeDefined();
      if ('quest' in c) expect(QUESTS[c.quest], where).toBeDefined();
      if ('hasItem' in c) expect(sources(c.hasItem).length, `${where}: ${c.hasItem}`).toBeGreaterThan(0);
      if ('flag' in c && !c.flag.startsWith('mastery.')) expect(flagsSet.has(c.flag), `${where}: ${c.flag}`).toBe(true);
    };
    for (const q of quests) for (const c of q.prereq ?? []) check(c, q.id);
    // Act Two follows Act One.
    expect(PACHA_QUEST_DEFS.q_waking_in_pacha.prereq).toEqual([{ questDone: 'q_deep_door' }]);
  });

  it("every objective's target exists, and every item a step asks for has a source", () => {
    for (const q of quests) {
      expect(NPCS[q.giver], q.id).toBeDefined();
      for (const s of q.steps) {
        if (s.marker) expect(placed.has(s.marker), `${q.id}/${s.id} marker ${s.marker}`).toBe(true);
        for (const o of s.objectives) {
          const where = `${q.id}/${s.id}`;
          if (o.kind === 'talk') {
            expect(NPCS[o.npc], where).toBeDefined();
            expect(placed.has(o.npc), `${where}: ${o.npc} placed`).toBe(true);
            if (o.node) expect(DIALOGUE[NPCS[o.npc].dialogue].nodes[o.node], `${where}: ${o.node}`).toBeDefined();
          }
          if (o.kind === 'reach') expect(C.triggers.some((t) => t.id === o.trigger), `${where}: ${o.trigger}`).toBe(true);
          if (o.kind === 'interact') expect(placed.has(o.object), `${where}: ${o.object}`).toBe(true);
          if (o.kind === 'collect') {
            expect(ITEMS[o.item], `${where}: ${o.item}`).toBeDefined();
            expect(sources(o.item).length, `${where}: ${o.item} comes from somewhere`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('every fight drops its prize for certain: the Hearts, the trophies, the Last Verse and the sigils', () => {
    const certain = (def: string, item: string) => DROPS[def]?.items?.some((i) => i.item === item && i.chance === 1);
    for (const t of PACHA_TRIALS) expect(certain(t.warden, t.heart), `${t.warden} → ${t.heart}`).toBe(true);
    for (const h of HUNTS) expect(certain(h.def, h.trophy), `${h.def} → ${h.trophy}`).toBe(true);
    expect(certain('unsung', 'itm_last_verse')).toBe(true);
    for (const n of RANKS) expect(certain(rankConstruct(n), rankSigil(n)), rankConstruct(n)).toBe(true);
  });

  it('is tuned for levels 20 to 30: every fight it calls up', () => {
    const lessons = (def: string) => def.startsWith('sigil_construct_');
    for (const e of PACHA_TRIAL_REGION.enemies ?? []) {
      if (lessons(e.def)) continue;
      const lv = ENEMIES[e.def].level;
      expect(lv, e.def).toBeGreaterThanOrEqual(20);
      expect(lv, e.def).toBeLessThanOrEqual(30);
    }
  });

  it('the trials open at Mastery 2, 3, 4 and 5, each with its verse; the Heartwood at 6 with all four Hearts', () => {
    expect(TRIAL_RANK).toEqual({ embers: 2, frost: 3, storms: 4, bells: 5 });
    for (const t of PACHA_TRIALS) {
      expect(PACHA_QUEST_DEFS[t.quest].prereq, t.quest).toEqual([{ questDone: 'q_ropes_of_magic' }, { flag: `verse.${t.verse}` }, { flag: `mastery.${TRIAL_RANK[t.verse]}` }]);
    }
    expect(HEARTWOOD_RANK).toBe(6);
    expect(PACHA_QUEST_DEFS.q_the_unsung.prereq).toEqual([
      { questDone: 'q_ropes_of_magic' }, ...PACHA_TRIALS.map((t) => ({ hasItem: t.heart })), { flag: 'mastery.6' },
    ]);
    // "The Ropes of Magic" is what gives Mastery 2.
    expect(PACHA_QUEST_DEFS.q_ropes_of_magic.rewards).toContainEqual({ masteryRank: 2 });
  });

  it('each trial: reach the land, use its three objects, take the Heart, open the root bridge', () => {
    for (const t of PACHA_TRIALS) {
      const q = PACHA_QUEST_DEFS[t.quest];
      expect(q.steps.map((s) => s.id)).toEqual(['reach', expect.any(String), 'heart', 'wall']);
      expect(q.steps[1].objectives).toEqual(trialObjects(t).map((object) => ({ kind: 'interact', object })));
      expect(q.steps[1].onComplete).toEqual([{ spawnUnique: `warden_${t.verse}` }]);
      expect(q.steps[2].objectives).toEqual([{ kind: 'collect', item: t.heart, count: 1 }]);
      expect(q.steps[3].objectives).toEqual([{ kind: 'interact', object: bridgeKnot(t.verse) }]);
      for (const id of trialObjects(t)) expect(inPacha(placed.get(id)![0], placed.get(id)![2]), id).toBe(true);
    }
  });

  it('every summoned fight is called by something, and waits for its quest', () => {
    for (const e of PACHA_TRIAL_REGION.enemies ?? []) {
      if (!e.when) continue;
      expect(e.when.some((c) => 'quest' in c), `${e.id} waits for a quest step`).toBe(true);
      for (const c of e.when) if ('flag' in c) expect(flagsSet.has(c.flag), `${e.id}: ${c.flag}`).toBe(true);
    }
  });

  it("puts the Wizard's Gifts where the quest looks: the Glade Grove hidden, the first Ley Stone in Sproutvale", () => {
    const wall = C.objects!.find((o) => o.id === GIFTS.wall)!;
    const cache = C.chests.find((c) => c.id === GIFTS.groveCache)!;
    expect(wall.hidden).toBe('illusion');
    expect(cache.hidden).toBe('illusion');
    expect(cache.chest.items.map((i) => i.item).sort()).toEqual(['ley_compass', 'waystone']);
    expect(OBJECTS[GIFTS.ley].tag).toBe('ley');
    expect(OBJECTS[GIFTS.grove].tag).toBe('grove');
    const ley = placed.get(GIFTS.ley)!;
    expect(inPacha(ley[0], ley[2])).toBe(false);
    expect(Math.hypot(ley[0] - placed.get(GIFTS.leyCache)![0], ley[2] - placed.get(GIFTS.leyCache)![2])).toBeLessThan(6);
  });

  describe('the dialogue is the draft\'s', () => {
    const md = readFileSync('docs/dialogue-drafts/pacha.md', 'utf8');
    const blocks = [...md.matchAll(/^export const (\w+): DialogueGraph = (\{[\s\S]*?^\});$/gm)];
    const draft: Record<string, DialogueGraph> = {};
    for (const [, name, body] of blocks) draft[name] = new Function(`return (${body});`)() as DialogueGraph;
    /** The draft's "Ley Lines" lines are P5b's. */
    const ley = (node: string) => node.startsWith('ley_');
    /** Two lines lose a word the quest-polish test bans ("rocket"). */
    const RETOLD: Record<string, [string, string]> = {
      l0_gun2: ["A Soldier's rocket", "A Soldier's heavy shell"],
      t_ward2: ['The rocket is Blast', 'The heavy shell is Blast'],
    };
    /** Busy lines that go on to the hub, so a quest under way never shuts his menus away. */
    const TO_HUB = ['g_busy1', 'g_busy2', 'g_busy3', 'unsung_busy'];
    const wizard = Object.values(draft).find((g) => g.id === WIZARD)!;

    it("the Grand Wizard's lines and rules, in the draft's order", () => {
      expect(wizard).toBeDefined();
      expect(DIALOGUE[WIZARD]).toBe(GRAND_WIZARD_DIALOGUE);
      // The Ley Lines lines are P5b's patch (secrets.ts): leave every pack's patches out.
      const own = unpatched(GRAND_WIZARD_DIALOGUE);
      expect(own.entry.map((r) => r.node)).toEqual(wizard.entry.map((r) => r.node).filter((n) => !ley(n)));
      expect(Object.keys(own.nodes).sort()).toEqual(Object.keys(wizard.nodes).filter((n) => !ley(n)).sort());
      for (const [id, n] of Object.entries(wizard.nodes)) {
        if (ley(id)) continue;
        const live = GRAND_WIZARD_DIALOGUE.nodes[id];
        expect(live.speaker, id).toBe(n.speaker);
        expect(live.text, id).toBe(RETOLD[id] ? n.text.replace(...RETOLD[id]) : n.text);
        expect(live.next, id).toBe(TO_HUB.includes(id) ? 'hub' : n.next);
        expect((live.choices ?? []).map((c) => c.text), id).toEqual((n.choices ?? []).filter((c) => !ley(c.next ?? '')).map((c) => c.text));
        for (const c of live.choices ?? []) {
          const drafted = n.choices!.find((d) => d.text === c.text)!;
          expect(c.next, `${id}: ${c.text}`).toBe(id === 'g_offer' && c.text === 'Not yet.' ? 'hub' : drafted.next);
        }
      }
    });

    it("Elder Pepe's and Granny Nod's new lines, added by patches", () => {
      const lines = Object.fromEntries(PACHA_WIZARD_PATCHES.flatMap((p) => Object.entries(p.nodes)));
      for (const g of Object.values(draft).filter((d) => d.id === 'elder_pepe' || d.id === 'granny_nod')) {
        for (const [id, n] of Object.entries(g.nodes)) {
          if (id.startsWith('ds_')) continue; // "Dream Secrets" is P5b's.
          expect(lines[id], `${g.id}.${id}`).toEqual(n);
          expect(DIALOGUE[g.id].nodes[id]).toBe(lines[id]);
        }
      }
      // The Elder's offer goes ahead of every other rule; his after line just before his own.
      const elder = DIALOGUE.elder_pepe.entry.map((r) => r.node);
      expect(elder.slice(0, 2)).toEqual(['lv_hello', 'lv_busy']);
      expect(elder[elder.indexOf('after') - 1]).toBe('lv_after');
      expect(DIALOGUE.granny_nod.entry[0].node).toBe('lv_page');
    });

    it("leaves room for P5b's patches: every Wizard rule before `hub` is held by a quest or a one-time flag", () => {
      const rules = GRAND_WIZARD_DIALOGUE.entry;
      expect(rules.at(-1)).toEqual({ node: 'hub' });
      for (const r of rules.slice(0, -1)) expect(r.if?.length, r.node).toBeGreaterThan(0);
    });
  });
});
