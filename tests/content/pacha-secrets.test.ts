import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALOGUE, type DialogueGraph } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { GLADE_SHRINE } from '../../src/content/finding';
import { ITEMS } from '../../src/content/items';
import { routeProblems } from '../../src/content/life';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { QUESTS } from '../../src/content/quests';
import { FENNEL_DIALOGUE } from '../../src/content/packs/pacha/fennel';
import { RESIDENT_DIALOGUE, RESIDENT_NPCS, RESIDENT_REGION } from '../../src/content/packs/pacha/residents';
import {
  DREAM_SECRETS, dreamCacheId, ECHO_OF_PIP, GLADE_PAGE_CACHE, LEY_SITES, LEY_STONE_IDS, LIBRARY_PAGE, LIBRARY_PAGE_CACHE, PACHA_GROVES, PAGE_CACHES,
  SECRET_DIALOGUE_PATCHES, SECRET_QUEST_IDS, STARWEAVE_CHARMS, STARWEAVE_ROBE,
} from '../../src/content/packs/pacha/secrets';
import { overworldBounds, regionAt } from '../../src/content/world/regions';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { bakedGround } from './bakedGround';
import { walkGrid, type WalkGrid } from './walkGrid';

/**
 * Pacha's hidden places (expansion plan §6.6, §6.10, P5b): the groves' caches and the Library Pages,
 * the Ley Stones and their Wizard's Caches, the dream secrets, and the quests that ask for them.
 */

const C = WORLD_CONTENT;
const chest = (id: string) => C.chests.find((c) => c.id === id);
const REGIONS6 = ['sproutvale', 'bellmere', 'maple', 'willowrun', 'frostspine', 'veilfalls'] as const;
const GROVE_LANDS = ['glade', 'embers', 'frost', 'storms', 'bells'] as const;
const dreamCaches = REGIONS6.map((r) => dreamCacheId(r));
const myCaches = [...PAGE_CACHES.filter((id) => id !== 'grove_cache_glade'), ...LEY_SITES.map((s) => `cache_${s.id}`), ...dreamCaches];

describe('the hidden places: how many, and where they are', () => {
  it('has twelve Ley Stones, two in each waking region, each with its Wizard\'s Cache beside it', () => {
    expect(new Set(LEY_STONE_IDS).size).toBe(12);
    expect(LEY_STONE_IDS).toContain('ley_sproutvale_1');
    for (const r of REGIONS6) expect(LEY_STONE_IDS.filter((id) => id.startsWith(`ley_${r}_`)), r).toEqual([`ley_${r}_1`, `ley_${r}_2`]);
    for (const id of LEY_STONE_IDS) {
      const stone = (C.objects ?? []).find((o) => o.id === id);
      expect(stone, id).toBeDefined();
      expect(OBJECTS[id]?.tag, id).toBe('ley');
      const cache = chest(`cache_${id}`);
      expect(cache, `cache_${id}`).toBeDefined();
      expect(Math.hypot(cache!.pos[0] - stone!.pos[0], cache!.pos[2] - stone!.pos[2]), id).toBeLessThan(5);
    }
    for (const s of LEY_SITES) expect(regionAt(s.stone[0], s.stone[2]).id, s.id).toBe({ bellmere: 'town', maple: 'zen', willowrun: 'river', frostspine: 'mountains', veilfalls: 'waterfalls', sproutvale: 'sproutvale' }[s.region]);
  });

  it('has five hidden groves, each behind an illusion wall, each with a hidden cache and a Library Page', () => {
    for (const land of GROVE_LANDS) {
      const cache = chest(`grove_cache_${land}`);
      expect(cache, land).toBeDefined();
      expect(cache!.hidden, land).toBe('illusion');
      // The wall: the Glade's is P5a's object, the lands' are obstacles that never stand.
      const wall = [...(C.obstacles ?? []), ...(C.objects ?? [])].find((o) => o.id === `illusion_${land}`);
      expect(wall?.hidden, `illusion_${land}`).toBe('illusion');
    }
    for (const g of PACHA_GROVES) {
      expect(Math.hypot(g.cache[0] - g.wall[0], g.cache[2] - g.wall[2]), g.land).toBeLessThan(12);
      expect((C.objects ?? []).some((o) => o.id === `grove_heart_${g.land}` && OBJECTS[o.id]?.tag === 'grove'), g.land).toBe(true);
    }
  });

  it('has six Library Pages: one in each grove, one behind an illusion wall in the Library', () => {
    const pages = C.chests.filter((c) => c.chest.items.some((i) => i.item === LIBRARY_PAGE));
    expect(pages.map((c) => c.id).sort()).toEqual([...PAGE_CACHES].sort());
    for (const c of pages) {
      expect(c.chest.items.find((i) => i.item === LIBRARY_PAGE)!.count, c.id).toBe(1);
      expect(c.hidden, c.id).toBe('illusion');
    }
    expect(Math.hypot(GLADE_PAGE_CACHE.pos[0] - 5612, GLADE_PAGE_CACHE.pos[2] - 72)).toBeLessThan(6);
    const wall = (C.obstacles ?? []).find((o) => o.id === 'illusion_library')!;
    expect(wall.hidden).toBe('illusion');
    expect(Math.hypot(wall.pos[0] - LIBRARY_PAGE_CACHE.pos[0], wall.pos[2] - LIBRARY_PAGE_CACHE.pos[2])).toBeLessThan(2);
    expect(ITEMS[LIBRARY_PAGE].kind).toBe('quest');
  });

  it('has a dream secret in each waking region, its Dream Cache and moonlight there only while you dream', () => {
    expect(DREAM_SECRETS.map((d) => d.region).sort()).toEqual([...REGIONS6].sort());
    for (const d of DREAM_SECRETS) {
      const cache = chest(dreamCacheId(d.region))!;
      expect(cache.layer, d.region).toBe('dream');
      const shrine = C.shrines.find((s) => s.id === d.shrine)!;
      expect(shrine, d.shrine).toBeDefined();
      expect(Math.hypot(shrine.pos[0] - cache.pos[0], shrine.pos[2] - cache.pos[2]), d.region).toBeLessThan(100);
      const blocks = (C.obstacles ?? []).filter((o) => o.id.startsWith(`dream_secret_${d.region}_`));
      expect(blocks.length, d.region).toBe(d.blocks.length);
      for (const b of blocks) expect(b.layer, b.id).toBe('dream');
    }
    // Nothing else of the dream secrets stands in the waking world.
    for (const c of C.chests.filter((x) => x.id.startsWith('cache_dream_'))) expect(c.layer, c.id).toBe('dream');
  });

  it('fills every cache with Sprouts and Mastery XP, and never with a spell', () => {
    for (const id of myCaches) {
      const c = chest(id)!;
      expect(c.chest.sprouts ?? 0, id).toBeGreaterThan(0);
      expect(c.chest.masteryXp ?? 0, id).toBeGreaterThan(0);
      for (const it of c.chest.items) expect(ITEMS[it.item]?.teaches, `${id} holds ${it.item}`).toBeUndefined();
    }
  });
});

describe('the hidden places: every one can be walked to', () => {
  const ground = bakedGround();
  const hostiles = [
    ...(C.camps ?? []).flatMap((c) => c.members.map((m) => ({ id: c.id, x: c.pos[0] + m.at[0], z: c.pos[2] + m.at[1], sight: ENEMIES[m.def]?.aggroRange ?? 15 }))),
    ...C.enemies.filter((e) => !e.when).map((e) => ({ id: e.def, x: e.pos[0], z: e.pos[2], sight: ENEMIES[e.def]?.aggroRange ?? 15 })),
  ];
  /** Within 1.5 m of the spot: reached, dry, clear of props, and level to within 1.2 m. */
  const standable = (grid: WalkGrid, x: number, z: number) => {
    const reached = grid.reached;
    const y0 = ground.heightAt(x, z);
    if (y0 === null) return 'no ground';
    if (ground.waterEdge(x, z) < 1) return 'in or by water';
    // The grid knows a box collider's real shape (a hedge's circle would cover its whole grove).
    if (!grid.open(x, z)) return 'inside a prop';
    let reachedNear = false;
    for (let dz = -1.5; dz <= 1.5; dz += 0.5) for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
      const y = ground.heightAt(x + dx, z + dz);
      if (y === null || Math.abs(y - y0) > 1.2) return `not level at ${dx}, ${dz}`;
      if (reached(x + dx, z + dz)) reachedNear = true;
    }
    return reachedNear ? '' : 'not reached';
  };
  const calm = (x: number, z: number) => hostiles.filter((h) => Math.hypot(h.x - x, h.z - z) < h.sight + 4).map((h) => h.id);

  it('reaches every Ley Stone, Wizard\'s Cache and Dream Cache from the waking world\'s shrines', () => {
    const shrines = C.shrines.filter((s) => regionAt(s.pos[0], s.pos[2]).overworld);
    const grid = walkGrid(ground, overworldBounds(), shrines.map((s) => [s.pos[0], s.pos[2]] as const));
    const spots: [string, readonly number[]][] = [
      ...LEY_SITES.flatMap((s): [string, readonly number[]][] => [[s.id, s.stone], [`cache_${s.id}`, s.cache]]),
      ...DREAM_SECRETS.map((d): [string, readonly number[]] => [dreamCacheId(d.region), d.cache]),
    ];
    for (const [id, p] of spots) {
      expect(standable(grid, p[0], p[2]), id).toBe('');
      expect(calm(p[0], p[2]), id).toEqual([]);
    }
  });

  it('reaches every grove cache and the Library\'s page from the Glade and each land\'s bridge', () => {
    const shrine = C.shrines.find((s) => s.id === GLADE_SHRINE)!;
    // The bridges are props without colliders: each land floods from its bridge's end (as pacha-region.test.ts does).
    const heart = { x: 5504, z: 420 };
    const at = (deg: number) => [heart.x + 152 * Math.cos((deg * Math.PI) / 180), heart.z + 152 * Math.sin((deg * Math.PI) / 180)] as const;
    const grid = walkGrid(ground, { minX: 5120, minZ: 0, maxX: 5887, maxZ: 767 }, [[shrine.pos[0], shrine.pos[2]], at(180), at(135), at(45), at(0)]);
    for (const id of PAGE_CACHES) {
      const c = chest(id)!;
      expect(standable(grid, c.pos[0], c.pos[2]), id).toBe('');
    }
    for (const g of PACHA_GROVES) expect(standable(grid, g.heart[0], g.heart[2]), `grove_heart_${g.land}`).toBe('');
  });

  it('keeps each dream secret\'s moonlight off its cache, with a way in', () => {
    for (const d of DREAM_SECRETS) {
      const inside = (x: number, z: number, grow: number) => d.blocks.some(([dx, dz, hx, , hz, yaw]) => {
        const rx = x - dx, rz = z - dz, c = Math.cos(yaw), s = Math.sin(yaw);
        return Math.abs(rx * c - rz * s) < hx + grow && Math.abs(rx * s + rz * c) < hz + grow;
      });
      expect(inside(0, 0, 0.8), d.region).toBe(false);
      // Some way to the cache 3 m out is clear of every block.
      const ways = [0, 1, 2, 3, 4, 5, 6, 7].filter((k) => {
        const a = (k / 8) * Math.PI * 2;
        return [1, 2, 3].every((r) => !inside(Math.sin(a) * r, Math.cos(a) * r, 0.5));
      });
      expect(ways.length, d.region).toBeGreaterThan(0);
    }
  });

  it('stands Pip\'s echo bell apart from Bellmere\'s own bells, so each is the one you face', () => {
    const bell = (C.objects ?? []).find((o) => o.id === 'pip_echo_bell')!;
    for (const o of [...C.npcs, ...C.chests, ...(C.objects ?? []), ...C.shrines]) {
      if (o.id !== bell.id) expect(Math.hypot(o.pos[0] - bell.pos[0], o.pos[2] - bell.pos[2]), o.id).toBeGreaterThan(4);
    }
  });

  it('gives Pacha\'s residents routes that keep to the ground', () => {
    const content = { ...C, npcs: RESIDENT_REGION.npcs ?? [] } as RegionContent;
    expect(routeProblems(RESIDENT_NPCS, content, ground)).toEqual([]);
  });
});

describe('the hidden places: their quests', () => {
  it('asks for every stone, every page and every Dream Cache, and pays the Starweave set', () => {
    const ley = QUESTS.q_ley_lines;
    expect(ley.giver).toBe('grand_wizard');
    expect(ley.steps.flatMap((s) => s.objectives.map((o) => (o.kind === 'interact' ? o.object : '')))).toEqual([...LEY_STONE_IDS]);
    expect(ley.rewards).toContainEqual({ give: STARWEAVE_ROBE });
    const pages = QUESTS.q_lost_pages;
    expect(pages.giver).toBe('fennel');
    expect(pages.steps[0].objectives).toEqual([{ kind: 'collect', item: LIBRARY_PAGE, count: PAGE_CACHES.length }]);
    const dreams = QUESTS.q_dream_secrets;
    expect(dreams.giver).toBe('granny_nod');
    expect(dreams.steps.flatMap((s) => s.objectives.map((o) => (o.kind === 'interact' ? o.object : ''))).sort()).toEqual([...dreamCaches].sort());
    // A Starweave charm for every two secrets.
    const charms = [...dreams.steps.flatMap((s) => s.onComplete ?? []), ...dreams.rewards].filter((fx) => 'give' in fx);
    expect(charms).toEqual(STARWEAVE_CHARMS.map((c) => ({ give: c })));
    for (const id of [STARWEAVE_ROBE, ...STARWEAVE_CHARMS]) expect(ITEMS[id], id).toBeDefined();
    for (const id of SECRET_QUEST_IDS) expect(QUESTS[id].steps.every((s) => s.objectives.every((o) => o.kind !== 'kill')), id).toBe(true);
  });
});

describe('the hidden places: the dialogue is the draft\'s', () => {
  const md = readFileSync('docs/dialogue-drafts/pacha.md', 'utf8');
  const inDraft = (text: string) => md.includes(text) || md.includes(text.replace(/'/g, "\\'")) || md.includes(JSON.stringify(text).slice(1, -1));
  const graphs: [string, DialogueGraph['nodes']][] = [
    ['echo_of_pip', ECHO_OF_PIP.nodes],
    ['fennel', FENNEL_DIALOGUE.fennel.nodes],
    ...Object.entries(RESIDENT_DIALOGUE).map(([id, g]): [string, DialogueGraph['nodes']] => [id, g.nodes]),
    ...SECRET_DIALOGUE_PATCHES.map((p): [string, DialogueGraph['nodes']] => [p.graph, p.nodes]),
  ];

  it('says every line as the draft has it', () => {
    for (const [graph, nodes] of graphs) {
      for (const [id, n] of Object.entries(nodes)) {
        expect(inDraft(n.text), `${graph}.${id}`).toBe(true);
        for (const c of n.choices ?? []) expect(inDraft(c.text), `${graph}.${id}: ${c.text}`).toBe(true);
      }
    }
  });

  it('puts the new lines for the Grand Wizard, Pip and Granny Nod where they never hide a turn-in', () => {
    for (const patch of SECRET_DIALOGUE_PATCHES) {
      const graph = DIALOGUE[patch.graph];
      expect(graph, patch.graph).toBeDefined();
      for (const [nid, node] of Object.entries(patch.nodes)) expect(graph.nodes[nid]).toBe(node);
      // Every rule is held by a quest, an item or a one-time flag, never a bare catch-all.
      for (const rule of patch.entry) expect(rule.if?.length, `${patch.graph} → ${rule.node}`).toBeGreaterThan(0);
      for (const rule of patch.entry) expect(graph.entry, `${patch.graph} → ${rule.node}`).toContain(rule);
    }
    expect(NPCS.echo_of_pip.dialogue).toBe('echo_of_pip');
    expect(DIALOGUE.talking_mushrooms_barks).toBe(RESIDENT_DIALOGUE.talking_mushrooms_barks);
  });
});
