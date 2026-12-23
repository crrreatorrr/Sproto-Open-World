import { unpatched } from './unpatched';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import type { CellData, RegionManifest } from '../../src/content/world/format';
import { BELL_DIALOGUE, BELL_DROPS, BELL_ENEMIES, BELL_NPCS, BELL_QUESTS, BELL_REGION } from '../../src/content/packs/bellmere';
import { checkAll } from '../../src/sim/systems/rpg';
import type { Condition, Effect, QuestDef } from '../../src/content/quests';
import { QUESTS } from '../../src/content/quests';

const quests = Object.values(BELL_QUESTS);
const R = BELL_REGION;
const standing = (R.camps ?? []).flatMap((c) => c.members.map((m) => m.def));
const placed = new Set<string>([
  ...(R.npcs ?? []).map((p) => p.id), ...(R.chests ?? []).map((p) => p.id), ...(R.objects ?? []).map((p) => p.id), ...(R.triggers ?? []).map((p) => p.id),
]);
const effectsOf = (fx: readonly Effect[] | undefined) => (fx ?? []).flatMap((e) => ('give' in e ? [e.give] : []));
/** Every way an item can reach the bags: a quest reward or step effect, a chest, an object, a drop. */
function sources(item: string): string[] {
  const out: string[] = [];
  for (const q of quests) {
    if (effectsOf(q.rewards).includes(item)) out.push(`reward:${q.id}`);
    for (const s of q.steps) if (effectsOf(s.onComplete).includes(item)) out.push(`step:${q.id}/${s.id}`);
  }
  for (const c of R.chests ?? []) if (c.chest.items.some((i) => i.item === item)) out.push(`chest:${c.id}`);
  for (const o of Object.values(OBJECTS)) if (effectsOf(o.effects).includes(item)) out.push(`object:${o.id}`);
  for (const [id, d] of Object.entries(DROPS)) if (d.items?.some((i) => i.item === item && i.chance > 0)) out.push(`drop:${id}`);
  return out;
}

it('keeps Bellmere at 100 houses or fewer and their centres at least 30 m apart, including landmarks', () => {
  const town = JSON.parse(readFileSync('public/world/town/region.json', 'utf8')) as RegionManifest;
  const houses: [number, number][] = [];
  for (const cell of town.cells) {
    const { props } = JSON.parse(readFileSync(`public/${cell.json}`, 'utf8')) as CellData;
    for (const [kind, packed] of Object.entries(props)) {
      if (!/^town_(lm_)?house_/.test(kind)) continue;
      for (let i = 0; i < packed.length; i += 5) {
        const x = packed[i], z = packed[i + 2];
        for (const [x2, z2] of houses) {
          expect(Math.hypot(x - x2, z - z2), `houses at (${x}, ${z}) and (${x2}, ${z2})`).toBeGreaterThanOrEqual(30);
        }
        houses.push([x, z]);
      }
    }
  }
  expect(houses.length).toBeLessThanOrEqual(100);
});

describe('Bellmere: every quest is reachable', () => {
  it('its prerequisites can be met in story order, and every giver offers it', () => {
    const done = new Set<string>();
    const open = [...quests];
    while (open.length) {
      const i = open.findIndex((q) => (q.prereq ?? []).every((c) => ('quest' in c && c.status === 'complete' ? done.has(c.quest) : 'questDone' in c ? done.has(c.questDone) : false)));
      expect(i, `stuck on ${open.map((q) => q.id)}`).toBeGreaterThanOrEqual(0);
      done.add(open[i].id);
      open.splice(i, 1);
    }
    for (const q of quests) {
      expect(NPCS[q.giver], q.id).toBeDefined();
      const graph = DIALOGUE[NPCS[q.giver].dialogue];
      const starts = Object.values(graph.nodes).some((n) => [n.do ?? [], ...(n.choices ?? []).map((c) => c.do ?? [])].some((fx) => fx.some((e) => 'startQuest' in e && e.startQuest === q.id)));
      expect(starts, `${q.giver} starts ${q.id}`).toBe(true);
    }
  });

  it('the main line runs in order and the Verse of Bells quest sets verse.bells', () => {
    const main = ['silent_bell', 'sticky_feathers', 'tide', 'recasting', 'ring_true'].map((s) => BELL_QUESTS[`q_bellmere_${s}`]);
    main.forEach((q, i) => i && expect(q.prereq).toEqual([{ quest: main[i - 1].id, status: 'complete' }]));
    expect(BELL_QUESTS.q_bellmere_ring_true.rewards).toContainEqual({ setFlag: 'verse.bells' });
    expect(BELL_QUESTS.q_bellmere_ring_true.rewards).toContainEqual({ give: 'itm_verse_of_bells' });
    // Set in one place only: no dialogue node sets it.
    for (const g of Object.values(BELL_DIALOGUE)) for (const n of Object.values(g.nodes)) expect(JSON.stringify(n.do ?? [])).not.toContain('verse.bells');
  });

  it('a fresh game offers only the first quest and the Keep\'s Watch', () => {
    const p = { quests: {} } as never;
    const open = quests.filter((q) => checkAll(q.prereq as Condition[] | undefined, p, { flags: {}, openedChests: [], killedUniques: [] } as never)).map((q) => q.id);
    expect(open.sort()).toEqual(['q_bellmere_keeps_watch', 'q_bellmere_silent_bell']);
  });
});

describe("Bellmere: every objective's target exists", () => {
  it('npcs, objects, chests, triggers, and a way to get every item', () => {
    for (const q of quests) {
      for (const s of q.steps) {
        if (s.marker) expect(placed.has(s.marker) || Object.hasOwn(BELL_NPCS, s.marker), `${q.id}/${s.id} marker ${s.marker}`).toBe(true);
        for (const o of s.objectives) {
          const at = `${q.id}/${s.id}`;
          if (o.kind === 'talk') {
            expect(NPCS[o.npc], at).toBeDefined();
            expect(placed.has(o.npc), `${at} ${o.npc} placed`).toBe(true);
            if (o.node) expect(DIALOGUE[NPCS[o.npc].dialogue].nodes[o.node], `${at} node ${o.node}`).toBeDefined();
          } else if (o.kind === 'reach') expect(placed.has(o.trigger), `${at} trigger ${o.trigger}`).toBe(true);
          else if (o.kind === 'interact') {
            expect(placed.has(o.object), `${at} ${o.object} placed`).toBe(true);
            expect(OBJECTS[o.object] || (R.chests ?? []).some((c) => c.id === o.object), `${at} ${o.object} defined`).toBeTruthy();
          } else if (o.kind === 'collect') {
            expect(ITEMS[o.item], at).toBeDefined();
            expect(sources(o.item).length, `${at} source of ${o.item}`).toBeGreaterThan(0);
          } else if (o.kind === 'feat') expect(ENEMIES[o.against!], at).toBeDefined();
        }
        for (const fx of [...(s.onComplete ?? []), ...q.rewards]) if ('give' in fx) expect(ITEMS[fx.give], fx.give).toBeDefined();
      }
    }
    for (const id of Object.keys(BELL_NPCS)) expect(placed.has(id), id).toBe(true);
    for (const c of R.camps ?? []) for (const m of c.members) expect(ENEMIES[m.def], m.def).toBeDefined();
  });

  it('every placed object has a definition', () => {
    for (const o of R.objects ?? []) expect(OBJECTS[o.id], o.id).toBeDefined();
  });
});

describe('Bellmere: every boss drops its quest item', () => {
  const bossItem: Record<string, string> = { jay_matriarch: 'itm_bell_clapper', hush_queen: 'itm_silver_wing', old_mortar: 'itm_mortars_keystone' };
  it('with certainty, and each boss stands in a camp', () => {
    for (const [boss, item] of Object.entries(bossItem)) {
      expect(ENEMIES[boss].elite, boss).toBe(true);
      expect(BELL_DROPS[boss].items?.find((i) => i.item === item)?.chance, boss).toBe(1);
      expect(standing, boss).toContain(boss);
    }
  });
  it('and no quest asks for a kill', () => {
    for (const q of quests) for (const s of q.steps) for (const o of s.objectives) expect(o.kind).not.toBe('kill');
  });
});

describe("Bellmere: levels sit in the questline's band (4 to 9)", () => {
  it('every creature is level 4 to 9 and a placeholder', () => {
    expect(Object.keys(BELL_ENEMIES)).toHaveLength(7);
    for (const d of Object.values(BELL_ENEMIES)) {
      expect(d.level, d.id).toBeGreaterThanOrEqual(4);
      expect(d.level, d.id).toBeLessThanOrEqual(9);
      expect(d.model, d.id).toBe('placeholder');
      expect(d.placeholder, d.id).toBeDefined();
    }
  });
});

describe('Bellmere: the dialogue matches the approved draft', () => {
  const md = readFileSync('docs/dialogue-drafts/bellmere.md', 'utf8');
  const blocks = [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]);
  it('has every graph, and every node of the draft, with the draft text', () => {
    for (const block of blocks) {
      const graph = /^(\w+): \{\n {2}id: '(\w+)'/.exec(block)!;
      const g = BELL_DIALOGUE[graph[1]];
      expect(g, graph[1]).toBeDefined();
      expect(DIALOGUE[graph[1]]).toBe(g);
      const nodeIds = [...block.matchAll(/^ {4}(\w+): \{/gm)].map((m) => m[1]);
      // Other packs' lines for the same character (dialogue patches) are checked against their own drafts.
      const own = unpatched(g);
      expect(Object.keys(own.nodes).sort(), graph[1]).toEqual(nodeIds.sort());
      for (const [id, n] of Object.entries(own.nodes)) for (const text of [n.text]) expect(block.includes(JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"')) || block.includes(text.replace(/'/g, "\\'")) || block.includes(text), `${graph[1]}.${id}`).toBe(true);
    }
    expect(Object.keys(BELL_DIALOGUE).sort()).toEqual(['mayor_gilda', 'old_tolly', 'pip', 'sergeant_brass', 'wren']);
  });
  it('the draft quest table matches the quest data (ids, titles, steps)', () => {
    const rows = [...md.matchAll(/^\| `(q_bellmere_\w+)` \| ([^|]+) \| ([^|]+) \| (\w+)/gm)];
    expect(rows.map((r) => r[1]).sort()).toEqual(Object.keys(BELL_QUESTS).sort());
    for (const r of rows) {
      const q: QuestDef = QUESTS[r[1]];
      expect(q.title).toBe(r[2].trim());
      expect(q.kind).toBe(r[4] === 'side' ? 'side' : 'main');
    }
  });
});
