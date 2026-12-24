import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { newMoment } from '../../src/net/presence/buffer';
import { ANIM, OP } from '../../src/net/presence/protocol';
import type { Person } from '../../src/net/presence/room';
import { loadLateViews } from '../../src/render/views/lateViewModels';
import { OTHERS_CAP, OTHERS_REACH, OtherPlayers, poseOf, PresenceRoom, type OthersFrame } from '../../src/render/views/OtherPlayers';
import type { QualityLevel } from '../../src/render/quality';
import { wading } from '../../src/world/water/wading';
import { PretendRoom, userId } from '../net/presence/pretendRoom';
import { BTN, combatWorld, idle, step } from '../sim/combatHelpers';

/** The other players' figures (src/render/views/OtherPlayers.ts), with a stick man for every model. */

const DT = 1 / 60;
const clip = (name: string, seconds = 1) => new THREE.AnimationClip(name, seconds, [new THREE.NumberKeyframeTrack('Hips.position[y]', [0, seconds], [0.9, 0.9])]);

function stickMan() {
  const root = new THREE.Group(), hips = new THREE.Bone(), spine = new THREE.Bone(), head = new THREE.Bone();
  hips.name = 'Hips';
  spine.name = 'Spine_01';
  head.name = 'Head';
  hips.position.y = 0.9;
  spine.position.y = 0.3;
  head.position.y = 0.4;
  root.add(hips);
  hips.add(spine);
  spine.add(head);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.4).translate(0, 0.9, 0), MATERIAL);
  root.add(mesh);
  return root;
}
const MATERIAL = new THREE.MeshStandardMaterial();

/** The same man as the real files have him: a hundredth of his size, blown up by a bone that comes after his mesh. */
function skinnedMan() {
  const root = new THREE.Group(), bone = new THREE.Bone();
  bone.scale.setScalar(100);
  const shape = new THREE.BoxGeometry(0.005, 0.018, 0.004).translate(0, 0.009, 0), n = shape.getAttribute('position').count;
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const mesh = new THREE.SkinnedMesh(shape, MATERIAL);
  root.add(mesh, bone);
  mesh.bind(new THREE.Skeleton([bone], [new THREE.Matrix4()]), new THREE.Matrix4());
  return root;
}

class Models {
  readonly asked: { key: string; priority?: string }[] = [];
  readonly given: { key: string; root: THREE.Group; gone: boolean }[] = [];
  readonly missing = new Set<string>();
  private readonly waiting = new Set<(key: string) => void>();
  man: (key: string) => THREE.Group = stickMan;

  async instance(key: string, priority?: string) {
    this.asked.push({ key, priority });
    const m = { key, root: this.man(key), gone: false };
    if (!this.missing.has(key)) this.given.push(m);
    return {
      root: m.root, real: !this.missing.has(key),
      clips: ['idle', 'walk', 'run', 'jump', 'ride', 'follow_walk', 'follow_run', 'gallop', 'attack_heavy'].map((n) => clip(n)).concat(clip('victory', 1.8)),
      dispose: () => {
        m.gone = true;
        m.root.removeFromParent();
      },
    };
  }
  onRecovered(cb: (key: string) => void) {
    this.waiting.add(cb);
    return () => this.waiting.delete(cb);
  }
  arrive(key: string) {
    this.missing.delete(key);
    for (const cb of [...this.waiting]) cb(key);
  }
  out(key?: string) {
    return this.given.filter((m) => !m.gone && (!key || m.key === key));
  }
}

let ids = 0;
function person(x: number, z = 0, extra: Partial<Person['now']> & { c?: number; name?: string } = {}): Person {
  const { c = 0, name, ...now } = extra;
  const at = { x, y: 0, z };
  return { slot: ids++, u: `id-${ids}`, c, name, here: true, now: { ...newMoment(), ...at, from: at, to: at, ...now } };
}

/** One view on open, flat ground, with a camera behind the player that looks along −Z. */
class Scene {
  readonly models = new Models();
  readonly compiled: string[] = [];
  ground: (x: number, z: number) => number | null = () => 0;
  people: Person[] = [];
  readonly camera = new THREE.PerspectiveCamera(90, 2, 0.1, 600);
  readonly frame: OthersFrame = { at: { x: 0, y: 0, z: 0 }, camera: this.camera, quality: 'high' };
  readonly view = new OtherPlayers({
    assets: this.models as unknown as AssetLoader,
    ground: (x, z) => this.ground(x, z),
    compile: async (o) => void this.compiled.push(((o.children[1] as THREE.Mesh).material as THREE.Material).customProgramCacheKey()),
  });

  constructor(quality: QualityLevel = 'high') {
    this.frame.quality = quality;
    this.camera.position.set(0, 3, 90);
    this.camera.updateMatrixWorld(true);
  }

  async play(seconds: number, each?: () => void): Promise<void> {
    for (let t = 0; t < seconds; t += DT) {
      each?.();
      this.view.update(DT, this.people, this.frame);
      this.view.root.updateMatrixWorld(true);
      await Promise.resolve();
      await new Promise((r) => setImmediate(r));
    }
  }

  /** The bodies drawn, by the model they are of. */
  figures(): THREE.Object3D[] {
    return this.view.root.children.filter((c) => c.name === 'Other player' && c.visible);
  }
  mesh(i = 0): THREE.Mesh {
    return this.figures()[i].children[0].children[1] as THREE.Mesh;
  }
}

// The bull's view is fetched on first use, which takes longer than these scenes play.
beforeAll(async () => void (await loadLateViews()));
afterEach(() => {
  wading.bull = 0;
  vi.unstubAllGlobals();
});

describe('who is drawn', () => {
  it('is the nearest 4, 8 or 12, by the graphics quality', async () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const s = new Scene(quality);
      s.people = Array.from({ length: 30 }, (_, i) => person(30 - i, 0));
      await s.play(1.2);
      expect(s.figures(), quality).toHaveLength({ low: 4, medium: 8, high: 12 }[quality]);
      const xs = s.figures().map((f) => f.position.x).sort((a, b) => a - b);
      expect(xs, quality).toEqual(Array.from({ length: OTHERS_CAP[quality] }, (_, i) => i + 1));
    }
  });

  it('is nobody further than 40, 55 or 64 m', async () => {
    expect(OTHERS_REACH).toEqual({ low: 40, medium: 55, high: 64 });
    for (const quality of ['low', 'medium', 'high'] as const) {
      const s = new Scene(quality), reach = OTHERS_REACH[quality];
      const near = person(0, -(reach - 4)), far = person(5, -(reach + 1));
      s.people = [near, far];
      await s.play(0.6);
      expect(s.figures(), quality).toHaveLength(1);
      // Whoever is drawn stays to the end of the reach, and then goes.
      near.now.z = -(reach - 0.5);
      await s.play(0.6);
      expect(s.figures(), quality).toHaveLength(1);
      near.now.z = -(reach + 0.5);
      await s.play(0.6);
      expect(s.figures(), quality).toHaveLength(0);
    }
  });

  it('is nobody where the ground is not loaded', async () => {
    const s = new Scene();
    s.ground = (x) => (x > 5 ? null : 0);
    s.people = [person(3), person(8)];
    await s.play(0.6);
    expect(s.figures().map((f) => f.position.x)).toEqual([3]);
  });

  it('begins a little inside that, so that nobody at the edge comes and goes', async () => {
    const s = new Scene('low');
    const p = person(0, -(OTHERS_REACH.low - 1));
    s.people = [p];
    await s.play(0.6);
    expect(s.figures()).toHaveLength(0);
    p.now.z = -(OTHERS_REACH.low - 4);
    await s.play(0.6);
    expect(s.figures()).toHaveLength(1);
  });

  it('changes when somebody comes clearly nearer, not with every step of two at the same distance', async () => {
    const s = new Scene('low');
    s.people = Array.from({ length: 5 }, (_, i) => person(10 + i * 0.1));
    await s.play(0.6);
    const xs = () => s.figures().map((f) => +f.position.x.toFixed(1)).sort((a, b) => a - b);
    expect(xs()).toEqual([10, 10.1, 10.2, 10.3]);
    s.people[4].now.x = 9;
    await s.play(1);
    expect(xs()).toEqual([10, 10.1, 10.2, 10.3]);
    s.people[4].now.x = 6;
    await s.play(1);
    expect(xs()).toEqual([6, 10, 10.1, 10.2]);
  });
});

describe('a body', () => {
  it('is the class, loads after everything else, and is drawn once it can fade', async () => {
    const s = new Scene();
    s.people = [person(1, 0, { c: 0 }), person(2, 0, { c: 1 }), person(3, 0, { c: 2 }), person(4, 0, { c: 3 }), person(5, 0, { c: 9 })];
    await s.play(0.6);
    expect(s.models.asked).toEqual(['player', 'player_soldier', 'player_pepe_warrior', 'player_pepe', 'player'].map((key) => ({ key, priority: 'later' })));
    // Once for each model, with the look that needs a program of its own.
    expect(s.compiled).toEqual(Array(4).fill('sow-other-player'));
  });

  it('is never a stand-in: it comes when its file does', async () => {
    const s = new Scene();
    s.models.missing.add('player');
    s.people = [person(1)];
    await s.play(0.6);
    expect(s.figures()).toHaveLength(0);
    s.models.arrive('player');
    await s.play(0.6);
    expect(s.figures()).toHaveLength(1);
  });

  it('comes and goes in part, and is whole with the material it came with', async () => {
    const s = new Scene();
    s.people = [person(1)];
    let part = 0;
    await s.play(0.6, () => {
      if (s.figures().length && s.mesh().material !== MATERIAL) part++;
    });
    expect(part).toBeGreaterThan(5);
    expect(s.mesh().material).toBe(MATERIAL);
    s.people = [];
    await s.play(0.1);
    expect(s.figures()).toHaveLength(1);
    expect(s.mesh().material).not.toBe(MATERIAL);
    await s.play(0.3);
    expect(s.figures()).toHaveLength(0);
    expect(s.models.out()).toHaveLength(0);
  });

  it('is gone at once when the view is cleared', async () => {
    const s = new Scene();
    s.people = [person(1), person(2, 0, { anim: ANIM.ride })];
    await s.play(1);
    expect(s.view.stats()).toMatchObject({ figures: 2, riding: 1 });
    s.view.clear();
    expect(s.figures()).toHaveLength(0);
    expect(s.view.stats().figures).toBe(0);
  });

  it('fades out and in again when somebody is suddenly somewhere else, and never slides there', async () => {
    const s = new Scene();
    const p = person(1);
    s.people = [p];
    await s.play(0.6);
    p.now.x = 21;
    p.now.jumps = 1;
    const xs = new Set<number>();
    let part = 0;
    await s.play(0.7, () => {
      for (const f of s.figures()) xs.add(f.position.x);
      if (s.figures().length && s.mesh().material !== MATERIAL) part++;
    });
    expect([...xs]).toEqual([1, 21]);
    expect(part).toBeGreaterThan(10);
    expect(s.mesh().material).toBe(MATERIAL);
  });

  it('does so on a slow screen as well, where one frame could be a long way', async () => {
    const s = new Scene();
    const p = person(1);
    s.people = [p];
    await s.play(0.6);
    p.now.x = 11;
    p.now.jumps = 1;
    const xs = new Set<number>();
    for (let i = 0; i < 6; i++) {
      s.view.update(0.2, s.people, s.frame);
      for (const f of s.figures()) xs.add(f.position.x);
    }
    expect([...xs]).toEqual([1, 11]);
  });

  it('does the same after a pause, when no jump was counted', async () => {
    const s = new Scene();
    const p = person(1);
    s.people = [p];
    await s.play(0.6);
    p.now.x = 21;
    const xs = new Set<number>();
    await s.play(0.7, () => s.figures().forEach((f) => xs.add(f.position.x)));
    expect([...xs]).toEqual([1, 21]);
  });

  it('stands on the terrain between two positions, and as high as told on a bridge', async () => {
    const s = new Scene();
    // A hill between two places at its foot.
    s.ground = (x) => Math.max(0, 1 - Math.abs(x));
    const p = person(0, 0, { from: { x: -2, y: 0, z: 0 }, to: { x: 2, y: 0, z: 0 }, k: 0.5 });
    s.people = [p];
    await s.play(0.6);
    expect(s.figures()[0].position.y).toBeCloseTo(1);
    const q = person(0, 5, { y: 3, from: { x: -2, y: 3, z: 5 }, to: { x: 2, y: 3, z: 5 }, k: 0.5 });
    s.people = [q];
    await s.play(1);
    expect(s.figures()[0].position.y).toBeCloseTo(3);
  });

  it('is not drawn behind the camera', async () => {
    const s = new Scene();
    s.camera.position.set(0, 2, 0);
    s.camera.updateMatrixWorld(true);
    s.people = [person(0, -10), person(0, 10)];
    await s.play(0.6);
    expect(s.figures().map((f) => f.position.z)).toEqual([-10]);
    expect(s.view.stats()).toMatchObject({ figures: 2, outOfView: 1 });
  });

  it('does not stand in the camera', async () => {
    const s = new Scene();
    const p = person(0, 85);
    s.people = [p];
    s.frame.at = { x: 0, y: 0, z: 80 };
    s.camera.position.set(0, 1.5, 90);
    s.camera.updateMatrixWorld(true);
    await s.play(0.6);
    expect(s.figures()).toHaveLength(1);
    for (let z = 85; z < 89.5; z += 0.05) {
      p.now.z = z;
      await s.play(DT);
    }
    await s.play(0.5);
    expect(s.figures()).toHaveLength(0);
  });
});

describe('what a body does', () => {
  /** The clip with the most weight. */
  const shows = (s: Scene) => {
    const f = [...(s.view as unknown as { figures: Map<Person, { anim: { currentClip: string; upperClip: string | null } }> }).figures.values()][0];
    return [f.anim.currentClip, f.anim.upperClip];
  };

  it('stands, walks, runs, jumps and rides', async () => {
    const s = new Scene();
    const p = person(1);
    s.people = [p];
    const steps: [number, number, string][] = [[ANIM.idle, 0, 'idle'], [ANIM.walk, 1.8, 'walk'], [ANIM.run, 5.2, 'run'], [ANIM.jump, 5, 'jump'], [ANIM.ride, 12, 'ride'], [ANIM.fly, 14, 'ride'], [ANIM.idle, 0, 'idle']];
    for (const [anim, speed, name] of steps) {
      p.now.anim = anim;
      p.now.speed = speed;
      await s.play(1);
      expect(shows(s), name).toEqual([name, null]);
    }
  });

  it('waves once with the whole body, and on the arms alone while the legs are busy', async () => {
    const s = new Scene();
    const p = person(1);
    s.people = [p];
    expect(s.view.wave(p)).toBe(false);
    await s.play(0.6);
    expect(s.view.wave(p)).toBe(true);
    await s.play(1);
    expect(shows(s)).toEqual(['victory', null]);
    await s.play(1);
    expect(shows(s)).toEqual(['idle', null]);
    p.now.anim = ANIM.ride;
    await s.play(0.5);
    s.view.wave(p);
    await s.play(1);
    expect(shows(s)).toEqual(['ride', 'victory']);
    await s.play(1);
    expect(shows(s)).toEqual(['ride', null]);
    expect(s.view.wave(person(3))).toBe(false);
  });
});

describe('the shadows', () => {
  /** How many extra draws they are, and who casts one, by distance. */
  const casting = (s: Scene) => {
    let draws = 0;
    s.view.root.traverseVisible((o) => void ((o as THREE.Mesh).isMesh && o.castShadow && draws++));
    return { draws, who: s.figures().filter((f) => (f.children[0].children[1] as THREE.Mesh).castShadow).map((f) => f.position.x).sort((a, b) => a - b) };
  };

  it('are the nearest ones, and no more draws than there is room for: a rider needs as many as the bull has parts', async () => {
    for (const [quality, most] of [['low', 0], ['medium', 5], ['high', 6]] as const) {
      const s = new Scene(quality);
      s.people = Array.from({ length: 12 }, (_, i) => person(12 - i));
      await s.play(1.5);
      expect(casting(s), quality).toEqual({ draws: most, who: Array.from({ length: most }, (_, i) => i + 1) });
      for (const p of s.people) p.now.anim = ANIM.ride;
      await s.play(1.5);
      expect(s.view.stats().riding, quality).toBe(OTHERS_CAP[quality]);
      expect(casting(s).draws, quality).toBeLessThanOrEqual(most);
    }
  });

  it('give way to the bodies: twelve riders stay within what all of it may cost', async () => {
    const s = new Scene();
    // The real bull is drawn in four parts.
    s.models.man = (key) => {
      const root = stickMan();
      if (key === 'pepe_bull') for (let i = 0; i < 3; i++) root.add(new THREE.Mesh(new THREE.BoxGeometry(), MATERIAL));
      return root;
    };
    s.people = Array.from({ length: 12 }, (_, i) => person(12 - i, 0, { anim: ANIM.ride }));
    await s.play(1.5);
    expect(s.view.stats()).toMatchObject({ figures: 12, riding: 12, draws: 60 });
    s.people = s.people.slice(6);
    await s.play(1);
    // The nearest rider has one again.
    expect(s.view.stats()).toMatchObject({ figures: 6, riding: 6, draws: 35 });
  });
});

describe('a bull', () => {
  const bulls = (s: Scene) => s.view.root.children.filter((c) => c.name !== 'Other player' && c.visible && c.children.length);

  it('carries its rider, stands on the ground, and is used again', async () => {
    const s = new Scene();
    const p = person(1, 0, { anim: ANIM.ride, speed: 5 });
    s.people = [p];
    await s.play(1);
    expect(bulls(s)).toHaveLength(1);
    expect(bulls(s)[0].position.x).toBeCloseTo(1);
    expect(s.models.out('pepe_bull')).toHaveLength(1);
    p.now.anim = ANIM.idle;
    p.now.speed = 0;
    await s.play(1);
    expect(bulls(s)).toHaveLength(0);
    p.now.anim = ANIM.ride;
    await s.play(1);
    expect(bulls(s)).toHaveLength(1);
    expect(s.models.asked.filter((a) => a.key === 'pepe_bull')).toHaveLength(1);
  });

  it('does not sink when the bull of this player stands in a fountain', async () => {
    const s = new Scene();
    s.people = [person(1, 0, { anim: ANIM.ride })];
    await s.play(1);
    wading.bull = 0.4;
    await s.play(0.5);
    expect(bulls(s)[0].position.y).toBeCloseTo(0, 5);
  });
});

describe('the names', () => {
  /** What was written onto the canvas. */
  function canvas(): string[] {
    const written: string[] = [];
    const context = new Proxy({}, { get: (_t, key) => (key === 'measureText' ? (t: string) => ({ width: t.length * 14 }) : key === 'fillText' ? (t: string) => written.push(t) : () => {}), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context, width: 0, height: 0 }) });
    return written;
  }

  it('are the class of a stranger and the name of a friend, all in one draw', async () => {
    const written = canvas();
    const s = new Scene();
    s.camera.position.set(0, 3, 12);
    s.camera.updateMatrixWorld(true);
    s.people = [person(1), person(2), person(3, 0, { c: 1, name: 'Kenji' }), person(4, 0, { c: 7 })];
    await s.play(0.6);
    expect(written.sort()).toEqual(['Kenji', 'Sproto', 'Wizard Sproto']);
    const names = s.view.root.children.filter((c) => c.name === 'Names of other players') as THREE.Mesh[];
    expect(names).toHaveLength(1);
    expect(names[0].geometry.drawRange.count).toBe(4 * 6);
    s.people = [];
    await s.play(0.6);
    expect(names[0].visible).toBe(false);
  });

  it('stand over the head, however the file has the body', async () => {
    for (const man of [stickMan, skinnedMan]) {
      const s = new Scene();
      s.models.man = man;
      s.people = [person(1)];
      await s.play(0.6);
      const [f] = (s.view as unknown as { figures: Map<Person, { labelAt: THREE.Vector3 }> }).figures.values();
      expect(f.labelAt.y, man.name).toBeGreaterThan(1.9);
      expect(f.labelAt.y, man.name).toBeLessThan(2.2);
    }
  });

  it('go on when more people have passed than the picture has rows', async () => {
    const written = canvas();
    const s = new Scene();
    s.camera.position.set(0, 3, 12);
    s.camera.updateMatrixWorld(true);
    for (let round = 0; round < 5; round++) {
      s.people = Array.from({ length: 12 }, (_, i) => person(i - 6, 0, { name: `P${round}-${i}` }));
      await s.play(1.2);
    }
    expect(new Set(written).size).toBe(60);
  });
});

describe('the sim', () => {
  it('does not know about them: the same hash, entities, target and save with and without', async () => {
    const TICKS = 180;
    const run = async (others: boolean) => {
      const { w, p } = await combatWorld({ seed: 7 });
      const hub = new PretendRoom(), me = userId(1), s = new Scene();
      let now = 50_000;
      const room = new PresenceRoom({ connect: () => hub.line(me), now: () => now, random: () => 0, onGreet: (from) => s.view.wave(from) });
      // They stand in the way and swing around you.
      const place = (i: number, t: number) => [Math.round(p.tf.pos.x * 100 + Math.sin(t / 30 + i) * 100), 0, Math.round(p.tf.pos.z * 100 + i * 20), 0, i % 6];
      const hashes: number[] = [];
      let most = 0;
      for (let t = 0; t < TICKS; t++) {
        step(w, { ...idle(), move: { x: 0, y: 1 }, ...(t % 40 === 5 ? { pressed: BTN.heavy, held: BTN.heavy } : {}) });
        if (others) {
          now += 1000 / 60;
          s.frame.at = p.tf.pos;
          room.update({ place: 'here', pose: poseOf(p), class: 'wizard', company: 'everyone', light: false });
          s.people = [...room.people];
          await s.play(DT);
          if (t % 12 === 5) await hub.tick();
          const at = Math.round(now) - 40_000;
          if (t === 17) hub.say(me, OP.NEAR, { t: at, all: 1, add: Array.from({ length: 12 }, (_, i) => ({ s: 20 + i, u: userId(20 + i), c: i % 4, p: place(i, t) })) });
          if (t > 17 && t % 12 === 5) hub.say(me, OP.MOVES, { t: at, p: Array.from({ length: 12 }, (_, i) => [20 + i, ...place(i, t)]) });
          if (t === 100) hub.say(me, OP.GREETED, { from: 20 });
          for (const o of room.people) room.greet(o);
          most = Math.max(most, s.view.stats().figures);
        }
        if (t % 10 === 9) hashes.push(w.hash());
      }
      if (others) {
        expect(most).toBe(12);
        expect(hub.take(me, OP.POSE).length).toBeGreaterThan(8);
        expect(hub.take(me, OP.GREET).length).toBeGreaterThan(0);
      }
      return { hashes, entities: w.entities.length, target: w.view().interactTarget(0), save: JSON.stringify(w.toSave({ savedAt: '', build: '', region: 'sproutvale' })) };
    };
    const alone = await run(false);
    expect(alone.hashes).toHaveLength(TICKS / 10);
    expect(await run(true)).toEqual(alone);
  });
});
