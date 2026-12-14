import { describe, expect, it } from 'vitest';
import type { SoundDef, Vec3Like } from '../../src/audio/api';
import { WebMixer } from '../../src/audio/engine/Mixer';
import { Engine } from '../../src/audio/engine/SoundEngine';
import type { SoundTableEntry } from '../../src/audio/generated/soundTable';
import {
  BOSS_MAX, CULL, countHrtf, distanceGain, ENEMY_MAX, HRTF_MAX, HRTF_RADIUS, makePanner, maxOf, modelOf, OCCLUSION_DB,
  occlusionGain, poseListener, rebalanceHrtf, refOf, terrainOcclusion, type HrtfVoice,
} from '../../src/audio/engine/spatial';
import { FakeContext, FakePanner, flush } from './fakeAudio';

/** Positional sound (src/audio/engine/spatial.ts): panners, the HRTF cap, distance gains, the listener, occlusion. */
const ctxOf = () => new FakeContext();
const panner = (ctx: FakeContext, model: PanningModelType): PannerNode => {
  const p = ctx.createPanner();
  p.panningModel = model;
  return p as unknown as PannerNode;
};
const at = (x: number, y = 0, z = 0): Vec3Like => ({ x, y, z });
const dB = (g: number) => 20 * Math.log10(g);

describe('HRTF cap (AUDIO_SPEC §9: at most 8)', () => {
  it('modelOf never gives HRTF once 8 play, even to a boss or a def that asks for it', () => {
    const boss = { group: 'boss' as const, spatial: { model: 'hrtf' as const } };
    const enemy = { group: 'enemy' as const, spatial: {} };
    expect(modelOf(boss, 100, 0)).toBe('HRTF');
    expect(modelOf(boss, 100, HRTF_MAX)).toBe('equalpower');
    expect(modelOf({ group: 'enemy', spatial: { model: 'hrtf' } }, 3, HRTF_MAX)).toBe('equalpower');
    expect(modelOf(enemy, HRTF_RADIUS, 7)).toBe('HRTF');
    expect(modelOf(enemy, HRTF_RADIUS + 1, 0)).toBe('equalpower');
    expect(modelOf({ group: 'world', spatial: { model: 'equalpower' } }, 1, 0)).toBe('equalpower');
  });

  it('the engine holds the cap with 12 voices that all ask for HRTF', async () => {
    const ctx = new FakeContext();
    const mixer = new WebMixer({ ctx: () => ctx as unknown as AudioContext, howlerMaster: () => undefined, doc: null });
    mixer.attach();
    type Entry = SoundTableEntry & Partial<SoundDef>;
    const table: Entry[] = Array.from({ length: 12 }, (_, i) => ({
      id: `sfx_e${i}`, status: 'new', bus: 'sfx', dir: 'sfx', scope: 'play', group: 'enemy', spatial: { model: 'hrtf', max: 45 },
    }));
    const engine = new Engine(mixer, { play: () => true, preload: () => {} }, {
      formats: { ogg: true, webm: true }, base: 'a/', fetch: () => Promise.resolve(new ArrayBuffer(8)),
      random: () => 0.5, wallMs: () => 0, media: undefined,
    }, table);
    engine.allowLateLoads();
    await engine.preload(table.map((e) => e.id));
    await flush();
    engine.update();
    for (const e of table) engine.play(e.id, { pos: at(3) });
    const models = ctx.nodes.filter((n): n is FakePanner => n instanceof FakePanner).map((p) => p.panningModel);
    expect(models.length).toBeGreaterThan(HRTF_MAX);
    expect(models.filter((m) => m === 'HRTF')).toHaveLength(HRTF_MAX);
    expect(engine.stats().hrtf).toBe(HRTF_MAX);
  });

  /** Fake voices for rebalanceHrtf. */
  function voices(ctx: FakeContext, spec: { pri: number; x: number; hrtf?: boolean; group?: 'enemy' | 'boss' | 'world'; model?: 'equalpower' }[]): HrtfVoice[] {
    return spec.map((s) => ({
      panner: panner(ctx, s.hrtf ? 'HRTF' : 'equalpower'),
      hrtf: !!s.hrtf, alive: true, priority: s.pri, pos: at(s.x),
      def: { group: s.group ?? 'enemy', spatial: s.model ? { model: s.model } : {} },
    }));
  }

  it('rebalance hands the 8 slots out by priority, then distance', () => {
    const ctx = ctxOf();
    // Ten enemies at 1..10 m (priority 60), one boss at 100 m (90), one emitter-like voice that wants equal-power.
    const vs = voices(ctx, [
      ...Array.from({ length: 10 }, (_, i) => ({ pri: 60, x: i + 1, hrtf: i < 8 })),
      { pri: 90, x: 100, group: 'boss' as const },
      { pri: 95, x: 1, model: 'equalpower' as const },
    ]);
    rebalanceHrtf(vs, at(0));
    expect(countHrtf(vs)).toBe(HRTF_MAX);
    // The boss takes the farthest enemy's slot; the equal-power voice never gets one.
    expect(vs[10].hrtf).toBe(true);
    expect(vs.slice(0, 7).every((v) => v.hrtf)).toBe(true);
    expect(vs[7].hrtf || vs[8].hrtf || vs[9].hrtf).toBe(false);
    expect(vs[11].hrtf).toBe(false);
    for (const v of vs) expect((v.panner as unknown as FakePanner).panningModel).toBe(v.hrtf ? 'HRTF' : 'equalpower');
  });

  it('rebalance has hysteresis: a slot holder keeps it against a slightly nearer rival', () => {
    const ctx = ctxOf();
    const vs = voices(ctx, Array.from({ length: 9 }, (_, i) => ({ pri: 60, x: i + 1, hrtf: i < 8 })));
    expect(rebalanceHrtf(vs, at(0))).toBe(0);
    // The ninth moves just inside the eighth (8 m): 7.5 m is not 20% nearer, so nothing flips.
    vs[8].pos!.x = 7.5;
    expect(rebalanceHrtf(vs, at(0))).toBe(0);
    // At 5 m it is: the eighth loses its slot, the ninth gains it, and the cap holds.
    vs[8].pos!.x = 5;
    expect(rebalanceHrtf(vs, at(0))).toBe(2);
    expect(vs[7].hrtf).toBe(false);
    expect(vs[8].hrtf).toBe(true);
    expect(countHrtf(vs)).toBe(HRTF_MAX);
  });

  it('rebalance drops a voice that leaves the radius, with a margin', () => {
    const ctx = ctxOf();
    const vs = voices(ctx, [{ pri: 60, x: HRTF_RADIUS * 1.1, hrtf: true }, { pri: 60, x: HRTF_RADIUS * 1.1 }]);
    rebalanceHrtf(vs, at(0));
    expect(vs.map((v) => v.hrtf)).toEqual([true, false]);
    vs[0].pos!.x = HRTF_RADIUS * 1.3;
    rebalanceHrtf(vs, at(0));
    expect(vs[0].hrtf).toBe(false);
  });
});

describe('distance', () => {
  it('panners use inverse distance with the def\'s ref and max, or a per-play override', () => {
    const ctx = ctxOf();
    const enemy = makePanner(ctx as unknown as AudioContext, { group: 'enemy', spatial: {} }, at(10), 'equalpower') as unknown as FakePanner;
    expect(enemy).toMatchObject({ distanceModel: 'inverse', refDistance: 4, maxDistance: ENEMY_MAX, rolloffFactor: 1, coneOuterGain: 1 });
    expect(enemy.positionX.value).toBe(10);
    const boss = makePanner(ctx as unknown as AudioContext, { group: 'boss', spatial: { ref: 8 } }, at(0), 'HRTF') as unknown as FakePanner;
    expect(boss).toMatchObject({ refDistance: 8, maxDistance: BOSS_MAX, panningModel: 'HRTF' });
    const over = makePanner(ctx as unknown as AudioContext, { group: undefined, spatial: { ref: 8, max: 110 } }, at(0), 'equalpower', { ref: 6, max: 60 }) as unknown as FakePanner;
    expect(over).toMatchObject({ refDistance: 6, maxDistance: 60 });
    expect(maxOf({ group: 'world', spatial: {} })).toBe(60);
    expect(maxOf({ group: 'world', spatial: { max: 40 } }, { ref: 1 })).toBe(40);
    expect(refOf({ spatial: {} })).toBe(4);
  });

  it('the inverse gains: full to ref, about −20 dB at each category\'s max, never a clamp at max', () => {
    expect(distanceGain('inverse', 4, 45, 1, 2)).toBe(1);
    expect(distanceGain('inverse', 4, 45, 1, 8)).toBeCloseTo(0.5, 6);
    expect(dB(distanceGain('inverse', 4, ENEMY_MAX, 1, ENEMY_MAX))).toBeCloseTo(-21.0, 1);
    expect(dB(distanceGain('inverse', 8, BOSS_MAX, 1, BOSS_MAX))).toBeCloseTo(-23.5, 1);
    expect(dB(distanceGain('inverse', 4, 60, 1, 60))).toBeCloseTo(-23.5, 1);
    // Beyond max the inverse model keeps falling (the spec clamps only the linear model): hence the cull and the emitters' own edge fade.
    expect(distanceGain('inverse', 4, 45, 1, 90)).toBeLessThan(distanceGain('inverse', 4, 45, 1, 45));
    expect(distanceGain('linear', 4, 45, 1, 90)).toBe(0);
    expect(distanceGain('exponential', 4, 45, 1, 8)).toBeCloseTo(0.5, 6);
    expect(CULL).toBe(1.1);
  });
});

describe('listener', () => {
  it('writes the camera pose into the listener\'s params and the store, in place', () => {
    const ctx = ctxOf();
    const store = { pos: at(0), fwd: at(0, 0, -1) };
    const pos = store.pos, fwd = store.fwd;
    poseListener(ctx.listener as unknown as AudioListener, store, at(1, 2, 3), at(1, 0, 0), at(0, 1, 0));
    expect(store.pos).toBe(pos);
    expect(store.fwd).toBe(fwd);
    expect(store).toEqual({ pos: at(1, 2, 3), fwd: at(1, 0, 0) });
    const l = ctx.listener;
    expect([l.positionX.value, l.positionY.value, l.positionZ.value]).toEqual([1, 2, 3]);
    expect([l.forwardX.value, l.forwardY.value, l.forwardZ.value]).toEqual([1, 0, 0]);
    expect([l.upX.value, l.upY.value, l.upZ.value]).toEqual([0, 1, 0]);
  });

  it('keeps the last orientation when forward and up are parallel or zero, and uses setPosition/setOrientation where params are missing', () => {
    const ctx = ctxOf();
    const l = ctx.listener;
    poseListener(l as unknown as AudioListener, null, at(0), at(0, 0, -1), at(0, 1, 0));
    poseListener(l as unknown as AudioListener, null, at(5), at(0, 1, 0), at(0, 1, 0));
    expect(l.positionX.value).toBe(5);
    expect([l.forwardX.value, l.forwardY.value, l.forwardZ.value]).toEqual([0, 0, -1]);
    poseListener(l as unknown as AudioListener, null, at(6), at(0, 0, 0), at(0, 1, 0));
    expect(l.forwardZ.value).toBe(-1);
    const calls: string[] = [];
    const old = {
      setPosition: (x: number, y: number, z: number) => calls.push(`p ${x} ${y} ${z}`),
      setOrientation: (...a: number[]) => calls.push(`o ${a.join(' ')}`),
    };
    poseListener(old as unknown as AudioListener, null, at(1, 2, 3), at(0, 0, -1), at(0, 1, 0));
    poseListener(old as unknown as AudioListener, null, at(1, 2, 3), at(0, 1, 0), at(0, 1, 0));
    expect(calls).toEqual(['p 1 2 3', 'o 0 0 -1 0 1 0', 'p 1 2 3']);
  });
});

describe('terrain occlusion', () => {
  const flat = () => 0;
  const ridge = (x: number) => (x > 20 && x < 30 ? 15 : 0);
  it('is clear over flat or unknown ground, blocked behind a ridge', () => {
    expect(terrainOcclusion(flat, at(0), at(50, 2))).toBe(0);
    expect(terrainOcclusion(() => null, at(0), at(50, 2))).toBe(0);
    // Samples at 12.5, 25 and 37.5 m: the middle one is under the 15 m ridge.
    expect(terrainOcclusion(ridge, at(0), at(50, 2))).toBeCloseTo(1 / 3, 6);
    // A listener high above sees over it.
    expect(terrainOcclusion(ridge, at(0), at(50, 60))).toBe(0);
  });

  it('costs a few dB at most', () => {
    expect(occlusionGain(0)).toBe(1);
    expect(dB(occlusionGain(1))).toBeCloseTo(OCCLUSION_DB, 6);
    expect(occlusionGain(0.5)).toBeGreaterThan(occlusionGain(1));
  });
});
