import { describe, expect, it } from 'vitest';
import type { PlayOptions, Vec3Like, VoiceHandle } from '../../src/audio/api';
import { SOUND_DEFS } from '../../src/audio/generated/soundTable';
import {
  EDGE, edgeGain, EMITTERS, Emitters, EVERY, FIXED_EMITTERS, KEEP, MAX_EMITTERS, selectEmitters, SHRINE_HUM, type Candidate,
} from '../../src/audio/world/emitters';
import type { CellData } from '../../src/content/world/format';
import type { ReadonlySimView } from '../../src/sim/view';

/** World emitters (src/audio/world/emitters.ts): selection, hysteresis, per-play reach, edge fade, occlusion, pending files. */
const at = (x: number, y = 0, z = 0): Vec3Like => ({ x, y, z });

interface Played { id: string; o: PlayOptions; stops: number; gains: number[]; moves: number }
function harness(has: (id: string) => boolean = () => true) {
  const played: Played[] = [];
  const em = new Emitters((id, o = {}) => {
    const rec: Played = { id, o, stops: 0, gains: [], moves: 0 };
    played.push(rec);
    const v: VoiceHandle = {
      id, alive: true, startedAt: 0, position: () => 0,
      stop: () => { rec.stops++; },
      setGain: (g) => { rec.gains.push(g); },
      setRate: () => {},
      setPosition: () => { rec.moves++; },
      onEnded: () => {},
    };
    return v;
  }, has);
  return { em, played, live: () => played.filter((p) => p.stops === 0) };
}
const view = (entities: unknown[] = [], flags: Record<string, number> = {}) => ({ world: { flags }, entities } as unknown as ReadonlySimView);
/** One cell at (0, 0) holding these props ([x, y, z, yaw, scale] each). */
const cellsOf = (props: Record<string, number[]>) => {
  const cell: CellData = { cx: 0, cz: 0, props };
  return (cx: number, cz: number) => (cx === 0 && cz === 0 ? cell : null);
};
const flat = (...pts: [number, number][]) => pts.flatMap(([x, z]) => [x, 0, z, 0, 1]);

describe('emitter selection', () => {
  const fountain = EMITTERS.fountain;
  const fall = EMITTERS.wf_fall_tall;
  const c = (key: string, def: Candidate['def'], x: number): Candidate => ({ key, def, x, y: 0, z: 0 });

  it('keeps 8, ranked by distance relative to reach, so a loud far waterfall beats a quiet edge fountain', () => {
    const fountains = Array.from({ length: 8 }, (_, i) => c('fountain', fountain, 15 + i));
    const picked = selectEmitters([...fountains, c('wf_fall_tall', fall, 60)], at(0), () => false);
    expect(picked).toHaveLength(MAX_EMITTERS);
    // 60 / 110 = 0.55 ranks ahead of every fountain (15 / 25 = 0.6): the furthest fountain drops.
    expect(picked.some((p) => p.key === 'wf_fall_tall')).toBe(true);
    expect(picked.some((p) => p.x === 22)).toBe(false);
  });

  it('a playing emitter ranks 10% nearer, so the 8th and 9th do not swap on every step', () => {
    const cands = Array.from({ length: 9 }, (_, i) => c('fountain', fountain, 10 + i));
    const playing = (x: number) => (p: Candidate) => p.x === x;
    // The one at 18 m plays; the one at 17 m does not: 18 / 1.1 = 16.4 ranks it ahead.
    const picked = selectEmitters(cands, at(0), playing(18));
    expect(picked.map((p) => p.x)).toContain(18);
    expect(picked.map((p) => p.x)).not.toContain(17);
  });

  it('reach and hold out to max × KEEP', () => {
    const edge = [c('fountain', fountain, fountain.max * 1.05)];
    expect(selectEmitters(edge, at(0), () => false)).toHaveLength(0);
    expect(selectEmitters(edge, at(0), () => true)).toHaveLength(1);
    expect(selectEmitters([c('fountain', fountain, fountain.max * (KEEP + 0.01))], at(0), () => true)).toHaveLength(0);
  });

  it('the edge fade is full to 3/4 of max and nothing at max × KEEP', () => {
    expect(edgeGain(0, 20)).toBe(1);
    expect(edgeGain(20 * EDGE, 20)).toBe(1);
    expect(edgeGain(20, 20)).toBeGreaterThan(0);
    expect(edgeGain(20, 20)).toBeLessThan(0.5);
    expect(edgeGain(20 * KEEP, 20)).toBe(0);
  });
});

describe('Emitters', () => {
  it('start the nearest 8 of a cluster-merged field, with their own ref and max', () => {
    const h = harness();
    // Twelve market stalls in two clumps (cluster 15 m), twelve fountains in a row, one tall waterfall.
    const cells = cellsOf({
      market_stall: flat([0, 0], [5, 0], [10, 0], [0, 5], [5, 5], [10, 5], [300, 0], [305, 0], [310, 0], [300, 5], [305, 5], [310, 5]),
      fountain: flat(...Array.from({ length: 12 }, (_, i): [number, number] => [20 + i * 2, 20])),
      wf_fall_mid: flat([40, 0]),
    });
    h.em.frame(EVERY, at(10, 0, 10), cells, view());
    expect(h.played).toHaveLength(MAX_EMITTERS);
    expect(h.played.filter((p) => p.id === 'amb_crowd_market')).toHaveLength(1);
    const market = h.played.find((p) => p.id === 'amb_crowd_market')!;
    expect(market.o.pos).toEqual({ x: 5, y: 0, z: 2.5 });
    expect(market.o).toMatchObject({ loop: true, fadeIn: 1, spatial: { ref: 8, max: 35 } });
    const fall = h.played.find((p) => p.id === 'amb_em_waterfall');
    expect(fall?.o.spatial).toEqual({ ref: 6, max: 60 });
    expect(h.em.active).toHaveLength(MAX_EMITTERS);
  });

  it('keep playing emitters through later ticks without restarting them, and fade out the ones left behind', () => {
    const h = harness();
    const cells = cellsOf({ fountain: flat([10, 10]), zen_koi: flat([60, 60]) });
    h.em.frame(EVERY, at(10, 0, 12), cells, view());
    expect(h.played.map((p) => p.id)).toEqual(['amb_em_fountain']);
    for (let i = 0; i < 20; i++) h.em.frame(EVERY, at(10, 0, 12 + i * 0.1), cells, view());
    expect(h.played).toHaveLength(1);
    expect(h.played[0].stops).toBe(0);
    // Walk to the koi pond: the fountain fades, the koi start.
    h.em.frame(EVERY, at(60, 0, 62), cells, view());
    expect(h.played[0].stops).toBe(1);
    expect(h.live().map((p) => p.id)).toEqual(['amb_em_fountain']);
    expect(h.played[1].id).toBe('amb_em_fountain');
    expect(h.em.active.map((a) => a.key)).toEqual(['zen_koi']);
  });

  it('only re-choose every 0.25 s', () => {
    const h = harness();
    const cells = cellsOf({ fountain: flat([10, 10]) });
    h.em.frame(0.1, at(10, 0, 12), cells, view());
    h.em.frame(0.1, at(10, 0, 12), cells, view());
    expect(h.played).toHaveLength(0);
    h.em.frame(0.1, at(10, 0, 12), cells, view());
    expect(h.played).toHaveLength(1);
  });

  it('fade an emitter towards its edge once its fade-in is done', () => {
    const h = harness();
    const cells = cellsOf({ fountain: flat([0, 0]) });
    h.em.frame(EVERY, at(5), cells, view());
    expect(h.played[0].o.gain).toBe(1);
    for (let i = 0; i < 4; i++) h.em.frame(EVERY, at(5), cells, view());
    expect(h.played[0].gains).toEqual([]);
    // 24 m of a 25 m reach.
    h.em.frame(EVERY, at(24), cells, view());
    const g = h.played[0].gains.at(-1)!;
    expect(g).toBeGreaterThan(0);
    expect(g).toBeLessThan(1);
    expect(g).toBeCloseTo(edgeGain(24, 25), 6);
  });

  it('take a few dB off an emitter behind a ridge when the frame has a ground function', () => {
    const h = harness();
    const cells = cellsOf({ wf_fall_tall: flat([0, 0]), fountain: flat([45, 0]) });
    const ridge = (x: number) => (x > 15 && x < 35 ? 30 : 0);
    h.em.frame(EVERY, at(50, 2), cells, view(), ridge);
    const fall = h.played.find((p) => p.id === 'amb_em_waterfall')!;
    const fountain = h.played.find((p) => p.id === 'amb_em_fountain')!;
    expect(fountain.o.gain).toBe(1);
    expect(fall.o.gain!).toBeLessThan(1);
    expect(fall.o.gain!).toBeGreaterThan(0.5);
    // No ground function: no occlusion.
    const h2 = harness();
    h2.em.frame(EVERY, at(50, 2), cells, view(), null);
    expect(h2.played.find((p) => p.id === 'amb_em_waterfall')!.o.gain).toBe(1);
  });

  it('hum at shrines everywhere, but hear the fixed world points only with streamed cells (not in a dungeon)', () => {
    const shrine = { interactable: { kind: 'shrine' }, tf: { pos: at(1, 0, 1) } };
    const fire = FIXED_EMITTERS[0];
    const near = at(fire.pos[0] + 1, fire.pos[1], fire.pos[2]);
    const h = harness();
    h.em.frame(EVERY, near, null, view([{ ...shrine, tf: { pos: near } }]));
    expect(h.played.map((p) => p.id)).toEqual([SHRINE_HUM.sound]);
    const h2 = harness();
    h2.em.frame(EVERY, near, () => null, view());
    expect(h2.played.map((p) => p.id)).toEqual([fire.def.sound]);
  });

  it('honour the world flags', () => {
    const h = harness();
    const cells = cellsOf({ river_mill_wheel: flat([0, 0]) });
    h.em.frame(EVERY, at(5), cells, view([], {}));
    expect(h.played).toHaveLength(0);
    h.em.frame(EVERY, at(5), cells, view([], { 'mill.running': 1 }));
    expect(h.played.map((p) => p.id)).toEqual(['amb_em_mill_wheel']);
  });

  it('stay silent, without errors, while their files are pending (the manifest as it stands)', () => {
    const status = new Map(SOUND_DEFS.map((d) => [d.id, d.status]));
    const hasFile = (id: string) => ['new', 'generated', 'existing'].includes(status.get(id) ?? '');
    const h = harness(hasFile);
    const props: Record<string, number[]> = {};
    for (const key of Object.keys(EMITTERS)) props[key] = flat([5, 5]);
    const cells = cellsOf(props);
    const shrine = { interactable: { kind: 'shrine' }, tf: { pos: at(5, 0, 5) } };
    for (let i = 0; i < 8; i++) h.em.frame(EVERY, at(5, 0, 6), cells, view([shrine], { 'mill.running': 1, 'beacon.lit': 1 }));
    const expected = [...new Set([...Object.values(EMITTERS).map((d) => d.sound), SHRINE_HUM.sound])].filter(hasFile);
    // Only sounds with a file play, and never more voices than the cap (selection is by distance,
    // so which ones win is the selection tests' business).
    for (const id of new Set(h.played.map((p) => p.id))) expect(expected, id).toContain(id);
    expect(h.live().length).toBeLessThanOrEqual(MAX_EMITTERS);
    if (expected.length === 0) expect(h.played).toHaveLength(0);
  });

  it('a sound whose file is pending stays silent while the others play', () => {
    const pending = new Set(['amb_em_campfire', SHRINE_HUM.sound]);
    const h = harness((id) => !pending.has(id));
    const cells = cellsOf({ bld_signal_fire: flat([5, 5]), fountain: flat([6, 6]) });
    const shrine = { interactable: { kind: 'shrine' }, tf: { pos: at(5, 0, 5) } };
    for (let i = 0; i < 8; i++) h.em.frame(EVERY, at(5, 0, 6), cells, view([shrine]));
    expect(h.played.map((p) => p.id)).toEqual(['amb_em_fountain']);
  });

  it('stop() fades everything and starts afresh', () => {
    const h = harness();
    const cells = cellsOf({ fountain: flat([0, 0]) });
    h.em.frame(EVERY, at(5), cells, view());
    h.em.stop();
    expect(h.played[0].stops).toBe(1);
    expect(h.em.active).toHaveLength(0);
    h.em.frame(EVERY, at(5), cells, view());
    expect(h.played).toHaveLength(2);
  });
});
