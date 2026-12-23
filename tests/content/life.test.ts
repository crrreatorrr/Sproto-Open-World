import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODELS, type ModelKey } from '../../src/assets/manifest';
import { DIALOGUE, DIALOGUE_LINE_LIMIT, type DialogueGraph } from '../../src/content/dialogue';
import { ITEMS } from '../../src/content/items';
import { travelFlag } from '../../src/content/life';
import { MERCHANTS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { LIFE_ANIMALS, LIFE_DIALOGUE, LIFE_NPCS, LIFE_QUESTS, LIFE_REGION } from '../../src/content/packs/life';
import { QUESTS, type Condition, type Effect } from '../../src/content/quests';
import { TICK_HZ } from '../../src/content/tuning';
import { CROWD_SPOTS } from '../../src/content/world/crowds';
import { cellColliders, decodeCellBin } from '../../src/content/world/codec';
import { cellOf, type CellData, type RegionManifest } from '../../src/content/world/format';
import { REGIONS, regionAt, type RegionId } from '../../src/content/world/regions';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { choose, evs, interact, stand, tick1, village } from '../sim/m3Helpers';
import { bakedGround } from './bakedGround';

/**
 * WS-C6, life in every region (expansion plan §5.6, §10.8): the residents and travellers of every
 * region but Pacha, Mistwatch's two errands, the crowds and the animals. Routes over the baked world
 * are checked in tests/content/life-routes.test.ts; how residents walk and bark, in tests/sim/wander.test.ts.
 */

const ROOT = path.resolve(__dirname, '../..');
const ground = bakedGround();
const npcs = LIFE_REGION.npcs!;
const objects = LIFE_REGION.objects!;
const triggers = LIFE_REGION.triggers!;
const placed = (id: string) => npcs.find((n) => n.id === id);
const graphOf = (npc: string) => DIALOGUE[NPCS[npc].dialogue];
/** A resident walks its own loop; a traveller (travel set) walks between its stops. */
const residents = Object.values(LIFE_NPCS).filter((n) => !n.travel);
const travellers = Object.values(LIFE_NPCS).filter((n) => n.travel);
const BARK_LIMIT = 80;

describe('life: residents and travellers', () => {
  it('32 people, each placed once, with an npc_<id> model and their own dialogue', () => {
    expect(Object.keys(LIFE_NPCS)).toHaveLength(32);
    expect(npcs.map((n) => n.id).sort()).toEqual(Object.keys(LIFE_NPCS).sort());
    for (const n of Object.values(LIFE_NPCS)) {
      expect(n.model, n.id).toBe(`npc_${n.id}`);
      expect(NPCS[n.id], n.id).toBe(n);
      expect(graphOf(n.id), n.id).toBeDefined();
      expect(placed(n.id)!.npc, n.id).toBe(n.id);
    }
  });

  it('the wardens patrol separate sides of a secluded clearing in the Frostspine', async () => {
    const wardens = [placed('rowan')!, placed('alder')!];
    const [a, b] = wardens.map(n => n.pos);
    const separation = Math.hypot(a[0] - b[0], a[2] - b[2]);
    expect(separation).toBeGreaterThanOrEqual(8);
    expect(separation).toBeLessThanOrEqual(12);
    const [cx, cz] = cellOf(a[0], a[2]);
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/world/mountains/region.json'), 'utf8')) as RegionManifest;
    const cell = manifest.cells.find(c => c.cx === cx && c.cz === cz)!;
    const { heights } = decodeCellBin(fs.readFileSync(path.join(ROOT, 'public', cell.bin)), manifest.heightRange);
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', cell.json), 'utf8')) as CellData;
    const neighbours = [...WORLD_CONTENT.npcs, ...WORLD_CONTENT.enemies, ...WORLD_CONTENT.camps]
      .filter(other => !wardens.some(n => n.id === other.id));
    const { w, prog, p } = await village({ populate: false });
    try {
      w.loadCell(cellColliders(data, heights, manifest));
      w.populateWorld({
        npcs: wardens,
        shrines: [], chests: [], enemies: [], triggers: [],
      });
      for (const { id, pos: [x, y, z] } of wardens) {
        const route = LIFE_NPCS[id].route!;
        expect(route.points[0]).toEqual([x, z]);
        expect(route.points.length).toBeGreaterThanOrEqual(3);
        expect(regionAt(x, z).id).toBe('mountains');
        expect(ground.heightAt(x, z)).toBeCloseTo(y, 1);
        expect(y).toBeGreaterThan(100);
        for (const [px, pz] of route.points) {
          expect(cellOf(px, pz)).toEqual([cx, cz]);
          expect(Math.hypot(x - px, z - pz)).toBeLessThanOrEqual(4);
          expect(Math.min(...neighbours.map(n => Math.hypot(px - n.pos[0], pz - n.pos[2])))).toBeGreaterThan(90);
          expect(ground.waterEdge(px, pz)).toBeGreaterThan(50);
          expect(ground.propEdge(px, pz)).toBeGreaterThan(5);
          expect(Math.abs(ground.heightAt(px, pz)! - y)).toBeLessThan(0.25);
        }
        w.teleportPlayer(0, { x, y: y + 0.05, z: z - 2 });
        p.tf.yaw = p.tf.prevYaw = 0;
        for (let i = 0; i < 12; i++) tick1(w);
        tick1(w, interact());
        expect(prog().dialogue).toMatchObject({ npc: id, node: 'hello' });
        tick1(w, choose(0));
        expect(prog().dialogue?.node).toBe(id === 'rowan' ? 'tracks' : 'watch');
        tick1(w, choose(0));
        expect(prog().dialogue).toBeNull();
        expect(w.locate(id)).toMatchObject({ x, z });
        // The optional drill returns control without moving the warden during dialogue.
        tick1(w, interact());
        tick1(w, choose(1));
        expect(prog().dialogue).toEqual({ npc: id, node: 'drill' });
        tick1(w, choose(0));
        expect(prog().dialogue).toBeNull();
        expect(w.locate(id)).toMatchObject({ x, z });
      }
      // Step away after the demonstrations and check every leg against the actual terrain and props.
      w.teleportPlayer(0, { x: 113, y: ground.heightAt(113, 2054)! + 0.05, z: 2054 });
      const circuits = wardens.map(({ id }) => {
        const points = LIFE_NPCS[id].route!.points;
        return { id, left: [...points.slice(1), points[0]] };
      });
      let interrupted = false;
      for (let i = 0; i < 75 * TICK_HZ && circuits.some(c => c.left.length); i++) {
        tick1(w);
        for (const { id, left } of circuits) {
          if (!left.length) continue;
          const pos = w.locate(id)!;
          const [x, y, z] = placed(id)!.pos;
          const distance = Math.hypot(pos.x - x, pos.z - z);
          expect(distance).toBeLessThan(3.25);
          if (!interrupted && id === 'rowan' && distance > 1) {
            interrupted = true;
            const stop = { ...pos };
            w.teleportPlayer(0, { x: stop.x, y: y + 0.1, z: stop.z - 2 });
            p.tf.yaw = p.tf.prevYaw = 0;
            tick1(w, interact());
            tick1(w, choose(1));
            expect(prog().dialogue).toEqual({ npc: id, node: 'drill' });
            tick1(w, choose(0));
            for (let j = 0; j < 3.5 * TICK_HZ; j++) tick1(w);
            expect(w.locate(id)).toEqual(stop);
            w.teleportPlayer(0, { x: 113, y: ground.heightAt(113, 2054)! + 0.05, z: 2054 });
          }
          if (Math.hypot(pos.x - left[0][0], pos.z - left[0][1]) < 0.05) left.shift();
        }
      }
      expect(interrupted).toBe(true);
      for (const { id, left } of circuits) {
        expect(left, id).toEqual([]);
        expect(MODELS[LIFE_NPCS[id].model as ModelKey]).toMatchObject({ clips: ['idle', 'walk', 'attack', 'turnLeft', 'turnRight'] });
      }
    } finally {
      w.dispose();
    }
  });

  it('every one has a route and a bark of 80 characters or fewer', () => {
    for (const n of Object.values(LIFE_NPCS)) {
      expect(n.route?.points.length, n.id).toBeGreaterThan(0);
      expect(n.bark, n.id).toBe('bark');
      // The bark is the `<id>_barks` graph's pick when there is one (sim/systems/wander.ts), else the plain node.
      const news = DIALOGUE[`${n.dialogue}_barks`];
      const nodes = news ? news.entry.map((r) => news.nodes[r.node]) : [graphOf(n.id).nodes[n.bark!]];
      for (const node of nodes) {
        expect(node, n.id).toBeDefined();
        expect(node.text.length, `${n.id}: ${node.text}`).toBeLessThanOrEqual(BARK_LIMIT);
      }
    }
  });

  it('every traveller stops at triggers in the pack, and every stop is someone’s', () => {
    expect(travellers.map((n) => n.id).sort()).toEqual(['bard_tamberly', 'mags_pedlar', 'postie_clover']);
    const stops = travellers.flatMap((n) => n.travel!.stops);
    expect(triggers.map((t) => t.id).sort()).toEqual([...stops].sort());
    expect(residents.length).toBe(29);
  });

  it('every graph keeps its lines short and every entry points at a node', () => {
    for (const g of Object.values(LIFE_DIALOGUE)) {
      for (const r of g.entry) expect(g.nodes[r.node], `${g.id} → ${r.node}`).toBeDefined();
      for (const [id, node] of Object.entries(g.nodes)) {
        expect(node.text.length, `${g.id}.${id}`).toBeLessThanOrEqual(DIALOGUE_LINE_LIMIT);
        for (const next of [node.next, ...(node.choices ?? []).map((c) => c.next)]) if (next) expect(g.nodes[next], `${g.id}.${id} → ${next}`).toBeDefined();
      }
    }
  });

  it('Bard Tamberly sings the verse of the stop she is at', () => {
    const g = LIFE_DIALOGUE.bard_tamberly;
    const pick = (stop: number | undefined) => g.entry.find((r) => (r.if ?? []).every((c) => 'flag' in c && c.flag === travelFlag('bard_tamberly') && c.value === stop))!.node;
    // At home (no flag), then each stop in order: Bellmere, the Willowrun, Maple, Tarnhollow, Mistwatch, and Sproutvale again.
    expect([undefined, 1, 2, 3, 4, 5, 6].map(pick)).toEqual(['stop1', 'stop2', 'stop3', 'stop4', 'stop5', 'stop6', 'stop1']);
    expect(LIFE_NPCS.bard_tamberly.travel!.stops).toEqual(['life_bard_bellmere', 'life_bard_willowrun', 'life_bard_maple', 'life_bard_tarnhollow', 'life_bard_mistwatch', 'life_bard_sproutvale']);
  });
});

describe('life: the dialogue is the draft', () => {
  it('matches docs/dialogue-drafts/life.md, with the bard’s stop read from her travel flag', () => {
    const md = fs.readFileSync(path.join(ROOT, 'docs/dialogue-drafts/life.md'), 'utf8');
    const blocks = [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]);
    // Each block is one or more `id: { ... },` graphs, written as object properties.
    const draft = Object.assign({}, ...blocks.map((b) => new Function(`return ({${b}});`)() as Record<string, DialogueGraph>)) as Record<string, DialogueGraph>;
    // The draft's `bard.stop` 1–6 is the sim's travel flag, one lower (stop 1 is home, flag absent).
    for (const r of draft.bard_tamberly.entry) {
      for (const c of r.if ?? []) if ('flag' in c && c.flag === 'bard.stop') Object.assign(c, { flag: travelFlag('bard_tamberly'), value: (c.value ?? 0) - 1 });
    }
    expect(Object.keys(draft)).toHaveLength(34);
    expect(LIFE_DIALOGUE).toEqual(draft);
  });
});

/** Every effect and condition in a graph, its nodes' and its choices'. */
function walk(g: DialogueGraph): { effects: Effect[]; conditions: Condition[] } {
  const effects: Effect[] = [];
  const conditions: Condition[] = g.entry.flatMap((r) => r.if ?? []);
  for (const node of Object.values(g.nodes)) {
    effects.push(...(node.do ?? []));
    for (const c of node.choices ?? []) {
      effects.push(...(c.do ?? []));
      conditions.push(...(c.if ?? []));
    }
  }
  const flatten = (c: Condition): Condition[] => ('not' in c ? flatten(c.not) : [c]);
  return { effects, conditions: conditions.flatMap(flatten) };
}

describe('life: Mistwatch’s errands', () => {
  it('have no kill counts, and every target exists and is placed', () => {
    expect(Object.keys(LIFE_QUESTS).sort()).toEqual(['q_divers_ring', 'q_painters_pigment']);
    for (const q of Object.values(LIFE_QUESTS)) {
      expect(QUESTS[q.id], q.id).toBe(q);
      expect(placed(q.giver!), q.id).toBeDefined();
      for (const step of q.steps) {
        for (const o of step.objectives) {
          expect(o.kind, `${q.id}.${step.id}`).not.toBe('kill');
          if (o.kind === 'interact') {
            expect(OBJECTS[o.object], o.object).toBeDefined();
            expect(objects.some((p) => p.id === o.object), o.object).toBe(true);
          }
          if (o.kind === 'talk') {
            expect(placed(o.npc), o.npc).toBeDefined();
            if (o.node) expect(graphOf(o.npc).nodes[o.node], `${o.npc}.${o.node}`).toBeDefined();
          }
        }
        if (step.marker) expect(placed(step.marker) ?? objects.find((p) => p.id === step.marker), `${q.id} marker ${step.marker}`).toBeDefined();
      }
      for (const r of q.rewards ?? []) if ('give' in r) expect(ITEMS[r.give], r.give).toBeDefined();
    }
    for (const id of objects.map((p) => p.id)) for (const e of OBJECTS[id].effects ?? []) if ('give' in e) expect(ITEMS[e.give], `${id} gives ${e.give}`).toBeDefined();
  });

  it('every quest, shop and item the life dialogue names exists', () => {
    for (const g of Object.values(LIFE_DIALOGUE)) {
      const { effects, conditions } = walk(g);
      for (const e of effects) {
        if ('startQuest' in e) expect(QUESTS[e.startQuest], `${g.id}: ${e.startQuest}`).toBeDefined();
        if ('openShop' in e) expect(MERCHANTS[e.openShop], `${g.id}: ${e.openShop}`).toBeDefined();
        if ('give' in e) expect(ITEMS[e.give], `${g.id}: ${e.give}`).toBeDefined();
      }
      for (const c of conditions) {
        if ('quest' in c) expect(QUESTS[c.quest], `${g.id}: ${c.quest}`).toBeDefined();
        if ('questDone' in c) expect(QUESTS[c.questDone], `${g.id}: ${c.questDone}`).toBeDefined();
        if ('hasItem' in c) expect(ITEMS[c.hasItem], `${g.id}: ${c.hasItem}`).toBeDefined();
      }
    }
  });

  it('the errands’ pickups sit on the Veilfalls ground, clear of props', () => {
    for (const o of objects) {
      expect(regionAt(o.pos[0], o.pos[2]).id, o.id).toBe('waterfalls');
      const y = ground.heightAt(o.pos[0], o.pos[2]);
      expect(Math.abs(y! - o.pos[1]), o.id).toBeLessThan(0.5);
      expect(ground.waterEdge(o.pos[0], o.pos[2]), o.id).toBeGreaterThan(0);
      expect(ground.propEdge(o.pos[0], o.pos[2]), o.id).toBeGreaterThan(0.5);
    }
  });

  it('Mistwatch’s tents are baked into the Veilfalls, by the bard’s stop', () => {
    const r = REGIONS.find((x) => x.id === 'waterfalls')!;
    const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', r.manifest), 'utf8')) as RegionManifest;
    const tents: [number, number][] = [];
    for (const c of m.cells) {
      const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', c.json), 'utf8')) as CellData;
      const packed = data.props.mistwatch_tent ?? [];
      for (let i = 0; i + 5 <= packed.length; i += 5) tents.push([packed[i], packed[i + 2]]);
    }
    expect(tents).toHaveLength(3);
    const stop = triggers.find((t) => t.id === 'life_bard_mistwatch')!;
    for (const [x, z] of tents) expect(Math.hypot(x - stop.pos[0], z - stop.pos[2])).toBeLessThan(25);
  });
});

describe('life: every region but Pacha', () => {
  const LIVED: RegionId[] = ['sproutvale', 'town', 'zen', 'river', 'mountains', 'waterfalls', 'rootdeep'];
  it('has residents, a crowd and animals', () => {
    for (const id of LIVED) {
      const people = residents.filter((n) => regionAt(placed(n.id)!.pos[0], placed(n.id)!.pos[2]).id === id);
      const crowds = CROWD_SPOTS.filter((c) => regionAt(c.path[0][0], c.path[0][1]).id === id);
      const animals = LIFE_ANIMALS.habitats.filter((h) => regionAt(h.x, h.z).id === id);
      expect(people.length, `${id} residents`).toBeGreaterThan(0);
      expect(crowds.length, `${id} crowds`).toBeGreaterThan(0);
      expect(animals.length, `${id} animals`).toBeGreaterThan(0);
    }
    // Pacha's life is its own pack's (WS-C5).
    for (const n of npcs) expect(regionAt(n.pos[0], n.pos[2]).id, n.id).not.toBe('pacha');
  });

  it('every residence stands on the baked ground at its height', () => {
    for (const n of npcs) {
      const y = ground.heightAt(n.pos[0], n.pos[2]);
      expect(y, n.id).not.toBeNull();
      expect(Math.abs(y! - n.pos[1]), n.id).toBeLessThan(0.5);
    }
  });

  it('every crowd this pack adds walks dry ground clear of props', () => {
    // Include the older Palace Green loops now that they skirt the fountain steps.
    const green = CROWD_SPOTS.filter((c) => c.id.startsWith('sproutvale_green_'));
    expect(green).toHaveLength(2);
    const LIFE_CROWDS = CROWD_SPOTS.slice(CROWD_SPOTS.findIndex((c) => c.id === 'sproutvale_orchard_hands'));
    expect(LIFE_CROWDS).toHaveLength(13);
    const problems: string[] = [];
    for (const c of [...green, ...LIFE_CROWDS]) {
      const pts = c.path.length > 2 ? [...c.path, c.path[0]] : c.path;
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
          if (ground.heightAt(x, z) === null) problems.push(`${c.id}: off the ground at ${x.toFixed(1)}, ${z.toFixed(1)}`);
          else if (ground.waterEdge(x, z) < 0.3) problems.push(`${c.id}: in the water at ${x.toFixed(1)}, ${z.toFixed(1)}`);
          else if (ground.propEdge(x, z) < 0.4) problems.push(`${c.id}: in a prop at ${x.toFixed(1)}, ${z.toFixed(1)}`);
          else continue;
          break;
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('every animal’s species is defined; land animals stay dry, fish swim in deep enough water', () => {
    const surfaceAt = (x: number, z: number) => {
      let best = Infinity, y = NaN;
      for (const w of ground.water) {
        if (w.kind === 'pool') {
          const d = Math.hypot(x - w.center[0], z - w.center[1]) - w.radius;
          if (d < best) [best, y] = [d, w.y];
        } else {
          for (let i = 0; i + 1 < w.points.length; i++) {
            const a = w.points[i], b = w.points[i + 1], dx = b[0] - a[0], dz = b[1] - a[1];
            const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
            const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - w.halfWidth;
            if (d < best) [best, y] = [d, a[2] + (b[2] - a[2]) * t];
          }
        }
      }
      return y;
    };
    const problems: string[] = [];
    for (const h of LIFE_ANIMALS.habitats) {
      const sp = LIFE_ANIMALS.species[h.species];
      const at = `${h.species} at ${h.x}, ${h.z}`;
      if (!sp) { problems.push(`${at}: no species`); continue; }
      const g = ground.heightAt(h.x, h.z);
      if (g === null) { problems.push(`${at}: off the ground`); continue; }
      if (sp.shape === 'fish') {
        const s = surfaceAt(h.x, h.z);
        if (ground.waterEdge(h.x, h.z) > -h.radius - 0.3) problems.push(`${at}: swims out of the water`);
        if (h.surface === undefined || Math.abs(h.surface - s) > 0.3) problems.push(`${at}: surface ${h.surface}, water ${s.toFixed(2)}`);
        if (g > s - 0.6) problems.push(`${at}: water too shallow`);
      } else if (sp.shape !== 'flyer') {
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : h.radius;
          const x = h.x + r * Math.cos(a), z = h.z + r * Math.sin(a);
          const gy = ground.heightAt(x, z);
          if (gy === null || Math.abs(gy - g) > 2.5) problems.push(`${at}: off its ground at ${x.toFixed(0)}, ${z.toFixed(0)}`);
          else if (ground.waterEdge(x, z) < 0.3) problems.push(`${at}: wet at ${x.toFixed(0)}, ${z.toFixed(0)}`);
        }
      }
      if (h.cave) expect(regionAt(h.x, h.z).id, at).toBe('rootdeep');
    }
    expect(problems).toEqual([]);
  });
});

describe('life: barks that follow the news', () => {
  // Postie Clover at home in Sproutvale, on the test village's flat cells.
  const content: RegionContent = {
    npcs: [placed('postie_clover')!],
    shrines: [], chests: [], enemies: [],
    triggers: triggers.filter((t) => t.id.startsWith('life_postie_')),
  };
  const barkNear = async (done: string[]) => {
    const { w, prog } = await village({ content });
    for (const q of done) prog().quests[q] = { status: 'complete', step: 0, progress: [] };
    const [x, , z] = placed('postie_clover')!.pos;
    const nodes: string[] = [];
    for (let i = 0; i < 60 && nodes.length === 0; i++) {
      stand(w, x, z - 3);
      for (const b of evs(tick1(w), 'npcBark')) nodes.push(b.node);
    }
    w.dispose();
    return nodes;
  };

  it('Postie Clover shouts the latest news', async () => {
    expect(await barkNear([])).toEqual(['bark']);
    expect(await barkNear(['q_bellmere_ring_true'])).toEqual(['bell_done']);
    expect(await barkNear(['q_bellmere_ring_true', 'q_willowrun_first_storm', 'q_maple_light_kept_out', 'q_frost_the_frozen_song'])).toEqual(['all_done']);
  });
});
