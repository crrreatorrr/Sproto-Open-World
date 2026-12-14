/**
 * The architecture pass's code-quality rules for the cues and the world plugin
 * (docs/audio/SOUND_ARCHITECTURE.md §3.1, §3.5, §3.17): every synth sound goes into the node the
 * mixer hands out, never straight to the destination; the gun synth's throttle holds; the world
 * plugin leaves the play, region and dungeon scopes to the runtime and stops its emitter loops when
 * the player leaves the world; the synth bed leaves the hidden tab to the mixer.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioFrame, AudioRuntime, BusId, GunAudioEvent, MusicState, SfxGroup } from '../../src/audio/api';
import { Ambience } from '../../src/audio/Ambience';
import { createCombat } from '../../src/audio/cues';
import { playCritSfx, playDryFireSfx, playGunshot, playHitmarkerSfx, playReloadSfx, type GunshotType } from '../../src/audio/gunSfx';
import { createWorld } from '../../src/audio/world';
import { hoofGait, HOOF_GAITS } from '../../src/audio/world/footsteps';
import type { CellData } from '../../src/content/world/format';
import type { Entity, EntityId } from '../../src/sim/entity';
import type { ReadonlySimView } from '../../src/sim/view';
import { FakeContext, FakeNode, FakeParam } from './fakeAudio';
import { Clock, FakeEngine, FakeMixer } from './musicFakes';

// The synths use oscillators, a noise buffer and exponential ramps, which the shared fake leaves out.
(FakeParam.prototype as unknown as { exponentialRampToValueAtTime: FakeParam['linearRampToValueAtTime'] }).exponentialRampToValueAtTime =
  FakeParam.prototype.linearRampToValueAtTime;

class SynthContext extends FakeContext {
  sampleRate = 8000;
  createOscillator(): FakeNode {
    const o = new FakeNode(this, 'osc') as FakeNode & Record<string, unknown>;
    Object.assign(o, { type: 'sine', frequency: new FakeParam(440), start() {}, stop() {} });
    return o;
  }
  createBuffer(_ch: number, length: number): { getChannelData(): Float32Array } {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
}

/** Every node of the context reaches `into` and none reaches the destination directly. */
function routedInto(ctx: FakeContext, into: FakeNode): void {
  // A connection into an AudioParam (the wind's gust LFO) reaches on through the param's node.
  const ownerOf = (p: unknown): FakeNode | undefined => ctx.nodes.find((n) => Object.values(n).includes(p));
  const reaches = (n: FakeNode | undefined, seen = new Set<FakeNode>()): boolean => {
    if (!n) return false;
    if (n === into) return true;
    if (seen.has(n)) return false;
    seen.add(n);
    return n.outs.some((o) => reaches(o instanceof FakeNode ? o : ownerOf(o), seen));
  };
  const made = ctx.nodes.filter((n) => n !== ctx.destination && n !== into);
  expect(made.length).toBeGreaterThan(0);
  for (const n of made) {
    expect(n.outs, n.kind).not.toContain(ctx.destination);
    expect(reaches(n), `${n.kind} reaches the mixer input`).toBe(true);
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('gun synths', () => {
  /** A clock far from every earlier test's, so the throttle starts empty. */
  let wall = 1e6;
  const tick = (ms = 1000) => {
    wall += ms;
    vi.spyOn(performance, 'now').mockReturnValue(wall);
  };

  it('play into the node they are given, never the destination', () => {
    const types: GunshotType[] = ['mg', 'shotgun', 'sniper', 'handgun', 'machinepistol', 'bazooka', 'raygun', 'bigbullets', 'duckgun'];
    for (const t of types) {
      tick();
      const ctx = new SynthContext();
      const into = ctx.createGain();
      expect(playGunshot(t, 1, into as unknown as AudioNode), t).toBe(true);
      routedInto(ctx, into);
    }
    for (const fn of [
      (d: AudioNode) => playReloadSfx(1, 'start', d), (d: AudioNode) => playReloadSfx(1, 'end', d), (d: AudioNode) => playDryFireSfx(1, d),
      (d: AudioNode) => playCritSfx(1, d), (d: AudioNode) => playHitmarkerSfx(1, d),
    ]) {
      tick();
      const ctx = new SynthContext();
      const into = ctx.createGain();
      expect(fn(into as unknown as AudioNode)).toBe(true);
      routedInto(ctx, into);
    }
  });

  it('play nothing with no node (no Howler master gain), and never resume a context the mixer owns', () => {
    tick();
    expect(playGunshot('mg', 1)).toBe(false);
    tick();
    const ctx = new SynthContext();
    ctx.state = 'suspended';
    expect(playGunshot('mg', 1, ctx.createGain() as unknown as AudioNode)).toBe(true);
    expect(ctx.resumes).toBe(0);
  });

  it('throttle a held machine gun: three shots per 50 ms', () => {
    tick();
    const ctx = new SynthContext();
    const into = ctx.createGain() as unknown as AudioNode;
    const shots = [0, 1, 2, 3].map(() => playGunshot('mg', 1, into));
    expect(shots).toEqual([true, true, true, false]);
    tick(49);
    expect(playGunshot('mg', 1, into)).toBe(false);
    tick(2);
    expect(playGunshot('mg', 1, into)).toBe(true);
    expect(playGunshot('mg', 0, into)).toBe(false);
  });
});

describe('gun cues', () => {
  class InputMixer extends FakeMixer {
    readonly synth = new SynthContext();
    readonly inputs = new Map<string, FakeNode>();
    override get ctx(): AudioContext {
      return this.synth as unknown as AudioContext;
    }
    override input(bus: BusId, group?: SfxGroup): AudioNode {
      const k = group ? `${bus}.${group}` : bus;
      if (!this.inputs.has(k)) this.inputs.set(k, this.synth.createGain());
      return this.inputs.get(k) as unknown as AudioNode;
    }
  }

  it('route the synth stand-ins through the mixer group inputs', () => {
    vi.spyOn(performance, 'now').mockReturnValue(2e6);
    const clock = new Clock();
    const mixer = new InputMixer(clock);
    const engine = new FakeEngine(clock, mixer);
    const music: MusicState = { state: 'explore', bossFamily: null, lowHealth: false, stinger: null };
    const view = { now: 0, entities: [], events: [], get: () => undefined } as unknown as ReadonlySimView;
    const frame: AudioFrame = {
      view, me: 1 as EntityId, player: null, playerView: null, dt: 1 / 60, app: 'playing', mode: 'world',
      camera: { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, cells: null, region: null,
    };
    const rt: AudioRuntime = { engine, mixer, music, log: () => {}, frame };
    const combat = createCombat(rt);
    const gun = (entity: number, o: Partial<GunAudioEvent>): GunAudioEvent => ({
      entity: entity as EntityId, gunType: 'mg', fired: false, hit: false, crit: false, reloadStarted: false, reloadCompleted: false,
      dryFire: false, muzzle: { x: 5, y: 1, z: 5 }, ...o,
    });
    combat.gun(gun(1, { fired: true }), frame);
    const mine = mixer.inputs.get('sfx.player')!;
    expect(mine).toBeDefined();
    routedInto(mixer.synth, mine);
    // Someone else's gun: a panner at the muzzle, in front of the enemy group.
    const other = new InputMixer(clock);
    const combat2 = createCombat({ ...rt, mixer: other });
    combat2.gun(gun(9, { dryFire: true }), frame);
    const enemy = other.inputs.get('sfx.enemy')!;
    expect(other.synth.nodes.some((n) => n.kind === 'panner' && n.outs.includes(enemy))).toBe(true);
    routedInto(other.synth, enemy);
  });
});

describe('world plugin', () => {
  function setup() {
    const clock = new Clock();
    const mixer = new FakeMixer(clock);
    const engine = new FakeEngine(clock, mixer);
    const music: MusicState = { state: 'explore', bossFamily: null, lowHealth: false, stinger: null };
    const player = {
      id: 1 as EntityId, tf: { pos: { x: 10, y: 0, z: 10 }, vel: { x: 0, y: 0, z: 0 } },
    } as unknown as Entity;
    const view = {
      now: 0, entities: [player], events: [], dreaming: false, revealed: new Set<string>(), world: { flags: {} },
      get: (id: EntityId) => (id === player.id ? player : undefined), locate: () => null,
    } as unknown as ReadonlySimView;
    const cell: CellData = { cx: 0, cz: 0, props: { fountain: [12, 0, 12, 0, 1] } };
    const frame = (mode: AudioFrame['mode']): AudioFrame => ({
      view, me: player.id, player, playerView: null, dt: 0.3, app: 'playing', mode,
      camera: { pos: { x: 10, y: 1.6, z: 10 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } },
      cells: (cx, cz) => (cx === 0 && cz === 0 ? cell : null), region: mode === 'world' ? 'sproutvale' : null,
    });
    const rt: AudioRuntime = { engine, mixer, music, log: () => {}, frame: null };
    return { engine, world: createWorld(rt), frame };
  }

  it('leaves the play, region and dungeon scopes to the runtime', () => {
    const { engine, world, frame } = setup();
    world.frame!(frame('world'));
    world.frame!(frame('dungeon'));
    world.end!();
    expect(engine.loads).toEqual([]);
    expect(engine.released).toEqual([]);
  });

  it('stops its emitter loops when the player leaves the world', () => {
    const { engine, world, frame } = setup();
    engine.fileArrives('amb_em_fountain');
    for (let i = 0; i < 3; i++) world.frame!(frame('world'));
    const loop = engine.last('amb_em_fountain');
    expect(loop?.o.loop).toBe(true);
    expect(loop?.h.stopped).toBeNull();
    world.frame!(frame('yard'));
    expect(loop?.h.stopped).not.toBeNull();
  });
});

describe('synth bed', () => {
  it('plays into the ambience input it is given and leaves the hidden tab to the mixer', () => {
    const add = vi.fn();
    vi.stubGlobal('document', { hidden: false, addEventListener: add });
    try {
      const amb = new Ambience();
      const ctx = new SynthContext();
      const input = ctx.createGain();
      amb.start(input as unknown as AudioNode);
      expect(amb.started).toBe(true);
      amb.setLevel(1);
      amb.thunder();
      routedInto(ctx, input);
      expect(add).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('per-frame lookups', () => {
  it('hoofGait picks the first gait below the speed, else the last', () => {
    expect(hoofGait(0).gait).toBe('walk');
    expect(hoofGait(3).gait).toBe('trot');
    expect(hoofGait(7).gait).toBe('gallop');
    expect(hoofGait(1e9)).toBe(HOOF_GAITS[HOOF_GAITS.length - 1]);
  });
});
