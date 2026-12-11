import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DROPS } from '../../src/content/loot';
import { OBJECTS } from '../../src/content/objects';
import { QUESTS } from '../../src/content/quests';
import { SURFACE_AREAS } from '../../src/content/world/areas';
import { regionAt } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';

/**
 * Spec §5.5: today's seven collecting quests send you through more of the map. Each test finds a
 * quest's sources in the content (carriers, drop tables, objects, chests) and checks they sit in the
 * places §5.5 lists. A place in Sproutvale is its nearest named area (areas.ts); elsewhere, its region.
 */

type Spot = { id: string; x: number; z: number };

function areaAt(x: number, z: number): string {
  const region = regionAt(x, z);
  if (region.id !== 'sproutvale') return region.name;
  let best = SURFACE_AREAS[0];
  for (const a of SURFACE_AREAS) if (Math.hypot(a.x - x, a.z - z) < Math.hypot(best.x - x, best.z - z)) best = a;
  return best.name;
}

const placements = (region: string) => JSON.parse(readFileSync(`world-src/${region}/placements.json`, 'utf8'));
const SV = placements('sproutvale');
const TOWN = placements('town');
type Rect = [number, number, number, number];
const inRect = ([x0, z0, x1, z1]: Rect, x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

const camps = WORLD_CONTENT.camps ?? [];
const camp = (id: string): Spot => {
  const c = camps.find((k) => k.id === id);
  if (!c) throw new Error(`no camp ${id}`);
  return { id, x: c.pos[0], z: c.pos[2] };
};
const BARN = (() => {
  const p = SV.place.find((k: { key?: string }) => k.key === 'grove_barn_roof');
  return { x: p.at[0], z: p.at[1] };
})();

/** Camp members carrying `item` on their heads. */
const carriers = (item: string): Spot[] =>
  camps.flatMap((c) => c.members.filter((m) => m.carry === item).map((m) => ({ id: c.id, x: c.pos[0] + m.at[0], z: c.pos[2] + m.at[1] })));
/** Camp members whose drop table can give `item`. */
const droppers = (item: string): (Spot & { def: string })[] =>
  camps.flatMap((c) => c.members
    .filter((m) => DROPS[m.def]?.items?.some((i) => i.item === item))
    .map((m) => ({ id: c.id, def: m.def, x: c.pos[0] + m.at[0], z: c.pos[2] + m.at[1] })));
/** Every drop table entry that gives `item` is marked `dropOnce` (Task A1): once per camp. */
function everyDropOnce(item: string): void {
  const entries = Object.entries(DROPS).flatMap(([id, d]) => (d.items ?? []).filter((i) => i.item === item).map((i) => [id, i] as const));
  expect(entries.length).toBeGreaterThan(0);
  for (const [id, i] of entries) expect(i.dropOnce, id).toBe(true);
}
/** How many of `item` a quest's collect objective asks for. */
function collectCount(quest: string, item: string): number {
  const o = QUESTS[quest].steps.flatMap((st) => st.objectives).find((x) => x.kind === 'collect' && x.item === item);
  if (!o || o.kind !== 'collect') throw new Error(`${quest} collects no ${item}`);
  return o.count ?? 1;
}
/** Placed objects whose use gives `item`. */
const objectsGiving = (item: string): Spot[] =>
  (WORLD_CONTENT.objects ?? [])
    .filter((o) => OBJECTS[o.id]?.effects?.some((fx) => 'give' in fx && fx.give === item))
    .map((o) => ({ id: o.id, x: o.pos[0], z: o.pos[2] }));
/** Placed chests holding `item`. */
const chestsHolding = (item: string): Spot[] =>
  WORLD_CONTENT.chests.filter((c) => c.chest.items.some((i) => i.item === item)).map((c) => ({ id: c.id, x: c.pos[0], z: c.pos[2] }));
/** The placements a step's interact objectives name. */
const interactSpots = (quest: string, step: string): Spot[] => {
  const s = QUESTS[quest].steps.find((k) => k.id === step)!;
  return s.objectives.flatMap((o) => {
    if (o.kind !== 'interact') return [];
    const p = (WORLD_CONTENT.objects ?? []).find((k) => k.id === o.object);
    return p ? [{ id: p.id, x: p.pos[0], z: p.pos[2] }] : [];
  });
};
/** Each named place gets its own spot within `r` m (a greedy match, so no spot serves two places). */
function oneEach(spots: Spot[], places: Record<string, (s: Spot) => boolean>): Record<string, Spot> {
  const left = [...spots];
  const out: Record<string, Spot> = {};
  for (const [name, fits] of Object.entries(places)) {
    const i = left.findIndex(fits);
    expect(i, `nothing at ${name}: ${JSON.stringify(left)}`).toBeGreaterThanOrEqual(0);
    out[name] = left.splice(i, 1)[0];
  }
  return out;
}

const near = (to: { x: number; z: number }, r: number) => (s: Spot) => dist(s, to) <= r;
/** The far west edge of the Orchard. */
const farWest = (s: Spot) => s.x < 50 && areaAt(s.x, s.z) === 'Orchard Fields';
/** Just south of the Orchard's north hedge (the hedge row at z 224, x 40–84). */
const belowNorthHedge = (s: Spot) => s.x >= 40 && s.x <= 84 && s.z >= 196 && s.z < 224;

describe('spec §5.5: the seven quests spread across the map', () => {
  it('Pumpkin Thieves: one carrier in each of five places around the Orchard Fields', () => {
    expect(QUESTS.q_pumpkins.title).toBe('Pumpkin Thieves');
    const spots = carriers('stolen_pumpkin');
    expect(spots).toHaveLength(5);
    expect(new Set(spots.map((s) => s.id)).size).toBe(5);
    oneEach(spots, {
      'the south camp': (s) => s.id === 'orchard_south',
      'the scarecrow field': (s) => s.id === 'orchard_scarecrow',
      'the west edge': farWest,
      'below the north hedge': belowNorthHedge,
      'the path to the barn': near(BARN, 40),
    });
    for (const s of spots) expect(['Orchard Fields', 'Sprout Hollow'], s.id).toContain(areaAt(s.x, s.z));
  });

  it('Iron Gallery: the Gunners drop no Rivets; one wreck per salvage camp gives one', () => {
    expect(QUESTS.q_iron_gallery.title).toBe('Iron Gallery');
    expect(Object.values(DROPS).some((d) => d.items?.some((i) => i.item === 'rivet'))).toBe(false);
    const wrecks = objectsGiving('rivet');
    expect(wrecks).toHaveLength(5);
    for (const w of wrecks) {
      const gives = OBJECTS[w.id].effects!.filter((fx) => 'give' in fx && fx.give === 'rivet');
      expect(gives.map((fx) => ('count' in fx ? fx.count : undefined) ?? 1), w.id).toEqual([1]);
    }
    const at = oneEach(wrecks, Object.fromEntries(
      ['salvage_yard', 'salvage_midway', 'salvage_east', 'salvage_far', 'mix_willowrun_ford'].map((id) => [id, near(camp(id), 15)]),
    ));
    expect(areaAt(at.salvage_yard.x, at.salvage_yard.z)).toBe('Orchard Fields');
    for (const id of ['salvage_midway', 'salvage_east', 'salvage_far']) expect(regionAt(at[id].x, at[id].z).id, id).toBe('sproutvale');
    expect(areaAt(at.mix_willowrun_ford.x, at.mix_willowrun_ford.z)).toBe('the Willowrun');
    // The ford camp already has Rivet Gunners: the wreck is theirs.
    expect(camps.find((c) => c.id === 'mix_willowrun_ford')!.members.some((m) => m.def === 'rivet_gunner')).toBe(true);
  });

  it("Pumpkin Strength: Bramble camps in Sproutvale's far west, Bellmere's south-west gardens and the Willowrun's east fields", () => {
    expect(QUESTS.q_pumpkin_strength.title).toBe('Pumpkin Strength');
    expect(chestsHolding('giant_pumpkin')).toEqual([]);
    const sources = droppers('giant_pumpkin');
    expect(new Set(sources.map((s) => s.id)).size).toBe(3);
    expect(sources).toHaveLength(3);
    const at = oneEach(sources, {
      'the far west camp': (s) => s.id === 'bramble_west' && s.x === 60 && s.z === 472,
      "Bellmere's south-west gardens": (s) => areaAt(s.x, s.z) === 'Bellmere' && inRect(TOWN.zones.gardens_sw.rect, s.x, s.z),
      "the Willowrun's east fields": (s) => areaAt(s.x, s.z) === 'the Willowrun' && s.x > 1280,
    });
    // The moved camps keep today's levels: a Colossus and two Thralls, as before.
    for (const s of Object.values(at)) {
      expect(camps.find((c) => c.id === s.id)!.members.map((m) => m.def).sort(), s.id).toEqual(['bramble_colossus', 'bramble_thrall', 'bramble_thrall']);
    }
  });
  it('Pumpkin Strength: each Colossus gives its pumpkin once per camp (dropOnce, Task A1)', () => {
    everyDropOnce('giant_pumpkin');
    // Once per camp: the three pumpkins take all three camps.
    expect(new Set(droppers('giant_pumpkin').map((s) => s.id)).size).toBeGreaterThanOrEqual(collectCount('q_pumpkin_strength', 'giant_pumpkin'));
  });

  it("The Weaver's Thorns: four seed-bearing Wisps, one in each corner of the Thornwood; other Wisps drop none", () => {
    expect(QUESTS.q_weavers_thorns.title).toBe("The Weaver's Thorns");
    for (const id of ['wisp', 'rd_wisp']) expect(DROPS[id].items?.some((i) => i.item === 'thorn_seed') ?? false, id).toBe(false);
    const seeds = droppers('thorn_seed');
    expect(seeds).toHaveLength(4);
    expect(new Set(seeds.map((s) => s.id)).size).toBe(4);
    for (const s of seeds) {
      const entry = DROPS[s.def].items!.find((i) => i.item === 'thorn_seed')!;
      expect(entry.when, s.def).toBe('spell');
      expect(entry.chance, s.def).toBe(1);
      expect(entry.otherwise ?? 0, s.def).toBe(0);
      // Nearest-label lookups put the Thornwood's edges under Watchtower Hill or the Quarry: the
      // wood itself is the bake's own Thornwood zone.
      expect(inRect(SV.zones.thornwood.rect, s.x, s.z), s.id).toBe(true);
    }
    oneEach(seeds, {
      'the west perch': (s) => s.id === 'thorn_perch_west',
      'the centre': (s) => s.id === 'thorn_patrol_b',
      'the east grove': (s) => s.id === 'thorn_patrol_c',
      'the south patrol': (s) => s.id === 'thorn_wisp_a',
    });
    for (let i = 0; i < seeds.length; i++) for (let j = i + 1; j < seeds.length; j++) expect(dist(seeds[i], seeds[j])).toBeGreaterThan(50);
  });
  it("The Weaver's Thorns: each seed-bearing Wisp gives its seed once (dropOnce, Task A1)", () => {
    everyDropOnce('thorn_seed');
    // One seed-bearer per camp, so each Wisp's seed is its camp's one seed: four seeds, four corners.
    const seeds = droppers('thorn_seed');
    expect(new Set(seeds.map((s) => s.id)).size).toBe(seeds.length);
    expect(seeds.length).toBeGreaterThanOrEqual(collectCount('q_weavers_thorns', 'thorn_seed'));
  });

  it('Smoke on the Hills: five haystacks all over the Orchard', () => {
    expect(QUESTS.q_smoke_hills.title).toBe('Smoke on the Hills');
    const hay = interactSpots('q_smoke_hills', 'hay');
    expect(hay).toHaveLength(5);
    for (const h of hay) expect(areaAt(h.x, h.z), h.id).toBe('Orchard Fields');
    oneEach(hay, {
      'the south camp': near(camp('orchard_south'), 20),
      'the scarecrow field': near(camp('orchard_scarecrow'), 20),
      'the far west edge': farWest,
      'the north hedge': (s) => s.z >= 205 && s.z <= 244 && s.x <= 110,
      'the salvage yard': near(camp('salvage_yard'), 20),
    });
  });

  it("Bait: three decoys at the Orchard's edges", () => {
    expect(QUESTS.q_bait.title).toBe('Bait');
    const decoys = objectsGiving('sheep_decoy');
    expect(decoys).toHaveLength(3);
    oneEach(decoys, {
      'the far west': farWest,
      'below the north hedge': belowNorthHedge,
      'the barn near the village': (s) => dist(s, BARN) <= 20 && areaAt(s.x, s.z) === 'Sprout Hollow',
    });
  });

  it("The Collector's Last Map: three dig sites, at the hedge, on the quarry's north slope and in Bellmere's west outskirts", () => {
    const q = QUESTS.q_collectors_map;
    expect(q.title).toBe("The Collector's Last Map");
    // The hedge diggers give one shard, and the fight and the hedge door stay where they are.
    const diggers = q.steps.find((s) => s.id === 'diggers')!;
    expect(diggers.onComplete).toContainEqual({ give: 'seal_shard', count: 1 });
    expect(camp('hedge_diggers')).toMatchObject({ x: 79, z: 240 });
    const door = (WORLD_CONTENT.portals ?? []).find((o) => o.id === 'rd_surface_hedge_north')!;
    expect([door.pos[0], door.pos[2]]).toEqual([79.1, 226.4]);
    const sites = chestsHolding('seal_shard');
    expect(sites).toHaveLength(2);
    for (const s of sites) {
      expect(WORLD_CONTENT.chests.find((c) => c.id === s.id)!.chest.items).toEqual([{ item: 'seal_shard', count: 1 }]);
      // Guarded: a camp stands around the chest.
      expect(camps.some((c) => Math.hypot(c.pos[0] - s.x, c.pos[2] - s.z) <= 10 && c.members.length > 0), `${s.id} is guarded`).toBe(true);
    }
    oneEach(sites, {
      "the quarry's north slope": (s) => areaAt(s.x, s.z) === 'The Quarry' && s.z > 470,
      "Bellmere's west outskirts": (s) => areaAt(s.x, s.z) === 'Bellmere' && inRect(TOWN.zones.outskirts_w.rect, s.x, s.z) && s.x < 600,
    });
    // Three shards in all, and the door still asks for three.
    const total = 1 + sites.length;
    expect(total).toBe(3);
    expect(q.steps.find((s) => s.id === 'door')!.objectives).toContainEqual({ kind: 'collect', item: 'seal_shard', count: 3, consume: true });
  });
});
