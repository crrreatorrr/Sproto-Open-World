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
import { chance, watch } from '../net/presence/watch';
import { BTN, combatWorld, idle, step } from '../sim/combatHelpers';
import { tick1, ui, village } from '../sim/m3Helpers';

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
  /** Who still waits for a file. */
  get listeners(): number {
    return this.waiting.size;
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
  sink: (x: number, y: number, z: number, stands: boolean) => number = () => 0;
  people: Person[] = [];
  readonly camera = new THREE.PerspectiveCamera(90, 2, 0.1, 600);
  readonly frame: OthersFrame = { at: { x: 0, y: 0, z: 0 }, camera: this.camera, quality: 'high' };
  readonly view = new OtherPlayers({
    assets: this.models as unknown as AssetLoader,
    ground: (x, z) => this.ground(x, z),
    sink: (...at) => this.sink(...at),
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

/** The clip with the most weight, and the one on the arms, of the first figure. */
const shows = (s: Scene) => {
  const f = [...(s.view as unknown as { figures: Map<Person, { anim: { currentClip: string; upperClip: string | null } }> }).figures.values()][0];
  return [f.anim.currentClip, f.anim.upperClip];
};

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
    const waiting = s.models.listeners;
    s.models.arrive('player');
    await s.play(0.6);
    expect(s.figures()).toHaveLength(1);
    expect(s.models.listeners).toBe(waiting - 1);
  });

  it('waits for its file no longer than somebody is there', async () => {
    const s = new Scene();
    const always = s.models.listeners;
    s.models.missing.add('player');
    for (let i = 0; i < 20; i++) {
      s.people = [person(1), person(2)];
      await s.play(0.1);
      s.people = [];
      await s.play(0.1);
    }
    expect(s.models.listeners).toBe(always);
    s.people = [person(1)];
    await s.play(0.1);
    expect(s.models.listeners).toBe(always + 1);
    s.view.dispose();
    expect(s.models.listeners).toBe(0);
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

  it('is gone at once, and nobody else moves, when only some are to stay', async () => {
    const s = new Scene(), [a, b] = [person(1), person(3)];
    s.people = [a, b];
    await s.play(0.6);
    b.now.x = 9;
    s.view.keep([b]);
    expect(s.figures().map((f) => f.position.x)).toEqual([3]);
    expect([s.view.stats().figures, s.view.spotOf(a), s.models.out('player').length]).toEqual([1, null, 1]);
    s.view.keep([b]);
    expect(s.view.stats().figures).toBe(1);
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

  it('stays whole through an even flight whose positions come unevenly, and goes smoothly', async () => {
    // The bull with the throttle on, and the fastest it dives: up and down between 20 and 60 m.
    for (const speed of [24, 30]) {
      const { frames } = watch({ path: (t) => ({ x: 100 + t * speed * 0.9, y: 40 + 20 * Math.sin(t / 2), anim: ANIM.fly }), seconds: 40, upload: (i) => 30 + 300 * chance(i) });
      const s = new Scene();
      const p = person(0, 0);
      s.people = [p];
      let part = 0, hop = 0, last: number | null = null, i = 0;
      await s.play(38, () => {
        Object.assign(p.now, frames[i++]);
        s.frame.at = { ...p.now };
        s.camera.position.set(p.now.x, 40, 60);
        s.camera.updateMatrixWorld(true);
        if (i < 120) return;
        if (s.view.stats().whole !== 1) part++;
        const y = s.figures()[0]?.position.y ?? 0;
        if (last !== null) hop = Math.max(hop, Math.abs(y - last));
        last = y;
      });
      expect(part, `${speed} m/s`).toBe(0);
      expect(hop, `${speed} m/s`).toBeLessThan(0.7);
    }
  });

  it('stays whole when the bull lands at full speed and its positions come unevenly', async () => {
    // Every four seconds from a dive at 30 m/s to a gallop at 15.
    const lands = (t: number) => {
      const n = Math.floor(t / 4), s = t - n * 4;
      return { x: 100 + n * 90 + Math.min(s, 2) * 30 + Math.max(0, s - 2) * 15, y: Math.max(0, 2 - s) * 8, anim: s < 2 ? ANIM.fly : ANIM.ride };
    };
    for (const [vary, light] of [[200, false], [300, false], [300, true]] as const) {
      const { frames } = watch({ path: lands, seconds: 124, upload: (i) => 30 + vary * chance(i), light });
      const s = new Scene();
      const p = person(0, 0);
      s.people = [p];
      let part = 0, i = 0;
      await s.play(120, () => {
        Object.assign(p.now, frames[i++]);
        s.frame.at = { ...p.now };
        s.camera.position.set(p.now.x, 40, 60);
        s.camera.updateMatrixWorld(true);
        if (i > 120 && s.view.stats().whole !== 1) part++;
      });
      expect(p.now.jumps, `0 to ${vary} ms, light: ${light}`).toBe(0);
      expect(part, `0 to ${vary} ms, light: ${light}`).toBe(0);
    }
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

  it('goes up and down without a hop, also when the next height comes late', async () => {
    const s = new Scene();
    const p = person(1, 0, { anim: ANIM.fly, y: 10 });
    s.people = [p];
    await s.play(1);
    // Two metres higher at once, then a jump that ends on the ground.
    for (const [change, y] of [[{ y: 12 }, 12], [{ anim: ANIM.jump, y: 11 }, 11], [{ anim: ANIM.idle, y: 0 }, 0]] as const) {
      const from = s.figures()[0].position.y;
      Object.assign(p.now, change);
      let last = from, hop = 0;
      await s.play(1, () => {
        const h = s.figures()[0].position.y;
        hop = Math.max(hop, Math.abs(h - last));
        last = h;
      });
      expect(hop, String(y)).toBeLessThan(Math.abs(from - y) * 0.25);
      expect(s.figures()[0].position.y, String(y)).toBeCloseTo(y, 2);
    }
  });

  it('goes down into a fountain where they are, as this player does, with the name and the bull', async () => {
    const s = new Scene(), asked: boolean[] = [];
    // A basin round x = 6: its floor is 1.3 m up, and whoever stands on it is drawn 0.4 m lower.
    s.sink = (x, y, _z, stands) => (asked.push(stands), Math.abs(x - 6) < 2 && y > 1.2 && y < 1.4 ? 0.4 : 0);
    const up = { y: 1.3, from: { x: 0, y: 1.3, z: 0 }, to: { x: 0, y: 1.3, z: 0 } }, p = person(0, 0, up), q = person(0, 5, up);
    s.people = [p, q];
    await s.play(0.6);
    const [head] = (s.view as unknown as { figures: Map<Person, { labelAt: THREE.Vector3 }> }).figures.values();
    const dry = head.labelAt.y;
    expect(s.figures().map((f) => +f.position.y.toFixed(3))).toEqual([1.3, 1.3]);
    let last = 1.3, hop = 0;
    p.now.speed = 6;
    await s.play(2, () => {
      p.now.x = Math.min(6, p.now.x + 6 * DT);
      if (p.now.x === 6) p.now.speed = 0;
      const h = s.figures()[0].position.y;
      hop = Math.max(hop, Math.abs(h - last));
      last = h;
    });
    expect(s.figures().map((f) => +f.position.y.toFixed(3))).toEqual([0.9, 1.3]);
    expect(hop).toBeLessThan(0.15);
    expect(dry - head.labelAt.y).toBeCloseTo(0.4, 2);
    expect(new Set(asked)).toEqual(new Set([true]));
    p.now.anim = ANIM.ride;
    await s.play(1);
    const [bull] = s.view.root.children.filter((c) => c.name !== 'Other player' && c.visible && c.children.length);
    expect(bull.position.y).toBeCloseTo(0.9, 2);
    expect(s.figures()[0].position.y - bull.position.y).toBeLessThan(0.1);
    // A jump out of it: the water map lets them up by itself, and has to know that they do not stand.
    asked.length = 0;
    s.people = [p];
    Object.assign(p.now, { anim: ANIM.jump, y: 3 });
    await s.play(1);
    expect(s.figures()[0].position.y).toBeCloseTo(3, 2);
    expect(asked.at(-1)).toBe(false);
    // Whoever is seen only now is in the water already.
    const late = new Scene();
    late.sink = () => 0.4;
    late.people = [person(6, 0, up)];
    await late.play(0.05);
    expect((late.view.root.children.find((c) => c.name === 'Other player') as THREE.Object3D).position.y).toBeCloseTo(0.9, 2);
  });

  it('comes down and stands when nothing more is heard of a jump: on the terrain, or on the bridge it began on', async () => {
    const jump = { anim: ANIM.jump, y: 5.2, hangs: true };
    const cases: [string, Partial<Person['now']>, (x: number) => number, number][] = [
      ['from the hill', { stood: { x: 0, y: 4, z: 0 } }, (x) => 4 - x / 2, 3.5],
      ['from a bridge', { stood: { x: 0, y: 4, z: 0 } }, () => 1, 4],
      ['down from a tower', { stood: { x: 0, y: 9, z: 0 } }, () => 1, 1],
      ['from nobody knows where', { stood: null }, () => 1, 1],
    ];
    for (const [what, more, ground, y] of cases) {
      const s = new Scene();
      s.ground = ground;
      const p = person(1, 0, { ...jump, hangs: false, ...more });
      s.people = [p];
      await s.play(0.6);
      expect(s.figures()[0].position.y, what).toBeCloseTo(5.2);
      p.now.hangs = true;
      let hop = 0, last = 5.2;
      await s.play(1.5, () => {
        const h = s.figures()[0].position.y;
        hop = Math.max(hop, Math.abs(h - last));
        last = h;
      });
      expect(hop, what).toBeLessThan(0.2);
      expect(s.figures()[0].position.y, what).toBeCloseTo(y, 2);
      expect(shows(s), what).toEqual(['idle', null]);
      // And whoever sees them only now finds them standing.
      const late = new Scene();
      late.ground = ground;
      late.people = [person(1, 0, { ...jump, ...more })];
      await late.play(0.2);
      expect(late.figures()[0].position.y, what).toBeCloseTo(y, 2);
    }
  });

  it('stays up and still while its player fights from the jetpack without moving', async () => {
    const { w, p } = await village({ populate: false, cls: 'soldier' });
    tick1(w, ui([{ kind: 'godMode', on: true }]));
    tick1(w, ui([{ kind: 'equip', item: 'charm_jetpack' }]));
    // Fuel Cells make a hover of several seconds.
    for (let i = 0; i < 5; i++) tick1(w, ui([{ kind: 'installPart', item: 'jet_fuel_cell' }]));
    const hub = new PretendRoom(true), s = new Scene();
    let now = 50_000;
    const [me, you] = [userId(1), userId(2)].map((user) => new PresenceRoom({ connect: () => hub.line(user), now: () => now, random: () => 0 }));
    const at = { ...p.tf.pos };
    s.ground = () => at.y;
    s.frame.at = at;
    s.camera.position.set(at.x, at.y + 3, at.z + 30);
    s.camera.updateMatrixWorld(true);
    /** Ticks with these buttons: how high they are, and what the other page draws. */
    const play = async (ticks: number, held: number, each: (real: number, drawn: number, turned: number) => void = () => {}) => {
      for (let i = 0; i < ticks; i++) {
        tick1(w, { ...idle(), held, pressed: i ? 0 : held });
        now += 1000 / 60;
        me.update({ place: 'here', pose: [Math.round(at.x * 100), Math.round(at.y * 100), Math.round(at.z * 100), 0, 0], class: 'wizard', company: 'everyone', light: false });
        you.update({ place: 'here', pose: poseOf(p), class: 'soldier', company: 'everyone', light: false });
        s.people = [...me.people];
        await s.play(DT);
        if (Math.round(now / (1000 / 60)) % 12 === 0) await hub.tick();
        const f = s.figures()[0];
        if (f) each(p.tf.pos.y - at.y, f.position.y - at.y, f.rotation.y);
      }
    };
    await play(90, 0);
    await play(60, BTN.jump);
    await play(50, BTN.light);
    let frames = 0, still = 0, height = 0, off = 0, turns = 0, yaw: number | null = null;
    await play(500, BTN.light, (real, drawn, turned) => {
      frames++;
      if (real === height) still++;
      height = real;
      off = Math.max(off, Math.abs(real - drawn));
      if (yaw !== null) turns += Math.abs(turned - yaw);
      yaw = turned;
    });
    expect(frames).toBe(500);
    // The real game: they fired for more than eight seconds and did not move.
    expect(height).toBeGreaterThan(4);
    expect(still).toBeGreaterThan(480);
    expect(off).toBeLessThan(0.05);
    expect(turns).toBeLessThan(0.001);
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

/** The real bull is drawn in four parts. */
const fourParts = (key: string) => {
  const root = stickMan();
  if (key === 'pepe_bull') for (let i = 0; i < 3; i++) root.add(new THREE.Mesh(new THREE.BoxGeometry(), MATERIAL));
  return root;
};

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
    s.models.man = fourParts;
    // Also where the place would leave more.
    s.frame.spare = 200;
    s.people = Array.from({ length: 12 }, (_, i) => person(12 - i, 0, { anim: ANIM.ride }));
    await s.play(1.5);
    expect(s.view.stats()).toMatchObject({ figures: 12, riding: 12, draws: 60 });
    s.people = s.people.slice(6);
    await s.play(1);
    // The nearest rider has one again.
    expect(s.view.stats()).toMatchObject({ figures: 6, riding: 6, draws: 35 });
  });
});

describe('the room for draw calls', () => {
  it('is kept where the place itself takes most of it: the nearest who fit are drawn', async () => {
    const s = new Scene();
    s.models.man = fourParts;
    // Twelve riders cost 60 and more. This is what a full market leaves.
    s.people = Array.from({ length: 12 }, (_, i) => person(i + 1, 0, { anim: ANIM.ride }));
    s.frame.spare = 34;
    let most = 0;
    await s.play(2, () => (most = Math.max(most, s.view.stats().draws)));
    expect(most).toBeLessThanOrEqual(34);
    expect(s.view.stats()).toMatchObject({ figures: 6, riding: 6 });
    expect(s.figures().map((f) => Math.round(f.position.x)).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    // Others come nearer: they wait until those who go are gone.
    s.people = s.people.map((p) => person(p.now.x / 2, 0, { anim: ANIM.ride }));
    await s.play(1, () => (most = Math.max(most, s.view.stats().draws)));
    expect(s.figures().map((f) => f.position.x).sort((a, b) => a - b)).toEqual([0.5, 1, 1.5, 2, 2.5, 3]);
    expect(most).toBeLessThanOrEqual(34);
    // On foot they all fit, once the bulls are gone.
    for (const p of s.people) p.now.anim = ANIM.idle;
    await s.play(4, () => (most = Math.max(most, s.view.stats().draws)));
    expect(s.view.stats()).toMatchObject({ figures: 12, riding: 0 });
    expect(most).toBeLessThanOrEqual(34);
    // A place that takes far too much leaves nothing, and is forgotten as soon as any other.
    s.frame.spare = -300;
    await s.play(3);
    expect(s.view.stats()).toMatchObject({ figures: 0, draws: 0 });
    s.frame.spare = 62;
    await s.play(2);
    expect(s.view.stats()).toMatchObject({ figures: 12 });
  });

  it('goes quickly and comes back slowly, so that neither turning round nor one heavy frame makes anybody blink', async () => {
    const s = new Scene();
    s.models.man = fourParts;
    s.people = Array.from({ length: 12 }, (_, i) => person(i + 1, 0, { anim: ANIM.ride }));
    s.frame.spare = 59;
    await s.play(3);
    const all = s.view.stats().figures;
    expect(all).toBe(11);
    s.frame.spare = -300;
    await s.play(DT);
    s.frame.spare = 59;
    let whole = 12;
    await s.play(1, () => (whole = Math.min(whole, s.view.stats().whole)));
    // The furthest may go for it, and no other.
    expect(whole).toBeGreaterThanOrEqual(10);
    await s.play(1);
    s.frame.spare = 29;
    await s.play(0.7);
    expect(s.view.stats().figures).toBe(5);
    s.frame.spare = 59;
    await s.play(0.4);
    expect(s.view.stats().figures).toBeLessThan(8);
    await s.play(4);
    expect(s.view.stats().figures).toBe(all);
    // Another place is no turning round: there it counts from the start.
    s.frame.spare = 9;
    s.view.clear();
    await s.play(1);
    expect(s.view.stats().figures).toBe(1);
    s.view.clear();
    s.frame.spare = 59;
    await s.play(0.9);
    expect(s.view.stats().figures).toBe(all);
  });

  it('makes nobody blink where the place takes a few more and a few less in turn', async () => {
    for (const [less, every] of [[1, 0.5], [1, 0.1], [4, 0.5], [1, 3]]) {
      const s = new Scene(), what = `${less} less every ${every} s`;
      s.models.man = fourParts;
      s.people = Array.from({ length: 12 }, (_, i) => person(i + 1, 0, { anim: ANIM.ride }));
      s.frame.spare = 30;
      await s.play(2);
      expect(s.view.stats().whole, what).toBe(6);
      let t = 0, went = 0, last = 6, most = 0;
      await s.play(20, () => {
        t += DT;
        s.frame.spare = Math.floor(t / every) % 2 ? 30 : 30 - less;
        const { whole, draws } = s.view.stats();
        if (whole < last) went++;
        last = whole;
        // The sixth has a moment to fade out in.
        if (t > 1) most = Math.max(most, draws);
      });
      expect(went, what).toBe(1);
      expect(s.view.stats().whole, what).toBe(5);
      // Never more than there is at the worst of it: one place too few for a while, but none too many.
      expect(most, what).toBeLessThanOrEqual(30 - less);
      // Once it stays, the last place counts as well, and with plenty at once.
      s.frame.spare = 30;
      await s.play(6);
      expect(s.view.stats().whole, what).toBe(6);
      s.frame.spare = 25;
      await s.play(1);
      expect(s.view.stats().whole, what).toBe(5);
      s.frame.spare = 34;
      await s.play(1);
      expect(s.view.stats().whole, what).toBe(6);
    }
  });

  it('has everybody back soon after one heavy frame where there is plenty', async () => {
    const s = new Scene();
    s.models.man = fourParts;
    s.people = Array.from({ length: 12 }, (_, i) => person(i + 1, 0, { anim: ANIM.ride }));
    s.frame.spare = 100;
    await s.play(2);
    expect(s.view.stats().whole).toBe(12);
    s.frame.spare = -300;
    await s.play(0.1);
    s.frame.spare = 100;
    await s.play(2);
    expect(s.view.stats().whole).toBe(12);
  });

  it('is what it was when a frame cannot say how much there is', async () => {
    const s = new Scene();
    s.models.man = fourParts;
    s.people = Array.from({ length: 12 }, (_, i) => person(i + 1, 0, { anim: ANIM.ride }));
    // Not even the first one can.
    s.frame.spare = NaN;
    await s.play(2);
    expect(s.view.stats().whole).toBe(12);
    s.frame.spare = 40;
    await s.play(2);
    expect(s.view.stats().whole).toBe(8);
    s.frame.spare = NaN;
    let least = 12;
    await s.play(DT);
    s.frame.spare = 40;
    await s.play(2, () => (least = Math.min(least, s.view.stats().whole)));
    expect(least).toBe(8);
    for (const [spare, figures] of [[Infinity, 12], [-Infinity, 0]]) {
      s.frame.spare = spare;
      await s.play(5);
      expect(s.view.stats().figures, String(spare)).toBe(figures);
    }
  });

  it('ends at the first who does not fit: nobody further away is drawn instead of a near rider', async () => {
    for (const [riderAt, spare, drawn] of [[1, 3, []], [1, 4, []], [1, 7, [1, 2, 3]], [2, 4, [1]], [3, 6, [1, 2]]] as [number, number, number[]][]) {
      const s = new Scene();
      s.models.man = fourParts;
      s.people = Array.from({ length: 6 }, (_, i) => person(i + 1, 0, { anim: i + 1 === riderAt ? ANIM.ride : ANIM.idle }));
      s.frame.spare = spare;
      await s.play(2);
      expect(s.figures().map((f) => f.position.x).sort((a, b) => a - b), `a rider at ${riderAt}, ${spare} draw calls`).toEqual(drawn);
    }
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

  it('is the real one as soon as its file comes, under its rider and in the stable', async () => {
    const s = new Scene();
    s.models.missing.add('pepe_bull');
    const [a, b] = [person(1, 0, { anim: ANIM.ride }), person(2, 0, { anim: ANIM.ride })];
    s.people = [a, b];
    await s.play(1);
    b.now.anim = ANIM.idle;
    await s.play(1);
    // Neither the one in use nor the one that waits for a rider is the bull.
    expect(s.models.asked.filter((m) => m.key === 'pepe_bull')).toHaveLength(2);
    expect(s.models.out('pepe_bull')).toHaveLength(0);
    s.models.arrive('pepe_bull');
    await s.play(0.5);
    // The stand-ins have left the scene, both of them.
    expect(s.view.root.children.filter((c) => c.name !== 'Other player')).toHaveLength(1);
    expect(s.models.out('pepe_bull')).toHaveLength(1);
    expect(bulls(s)).toHaveLength(1);
    expect(s.view.stats()).toMatchObject({ figures: 2, whole: 2, riding: 1 });
    b.now.anim = ANIM.ride;
    await s.play(1);
    expect(s.models.out('pepe_bull')).toHaveLength(2);
    expect(bulls(s)).toHaveLength(2);
    // Another file changes nothing.
    const asked = s.models.asked.length;
    s.models.arrive('drake');
    await s.play(0.5);
    expect(s.models.asked).toHaveLength(asked);
  });

  it('does not wait in the stable as a stand-in once its file is there', async () => {
    const s = new Scene();
    s.models.missing.add('pepe_bull');
    s.people = [person(1, 0, { anim: ANIM.ride })];
    await s.play(1);
    s.people[0].now.anim = ANIM.idle;
    await s.play(1);
    const bullsKept = () => s.view.root.children.filter((c) => c.name !== 'Other player').length;
    expect(bullsKept()).toBe(1);
    s.models.arrive('pepe_bull');
    expect(bullsKept()).toBe(0);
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

  it('are one of the draw calls there is room for', async () => {
    canvas();
    const s = new Scene();
    s.models.man = fourParts;
    s.camera.position.set(0, 3, 12);
    s.camera.updateMatrixWorld(true);
    s.people = Array.from({ length: 8 }, (_, i) => person(i - 4, 0, { anim: ANIM.ride }));
    s.frame.spare = 30;
    await s.play(1.5);
    expect(s.view.stats()).toMatchObject({ figures: 5, draws: 26 });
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

  it('tell where they stand, for what is shown over them, while somebody is drawn', async () => {
    const s = new Scene(), you = person(2, 5), behind = person(0, 200), far = person(500);
    s.frame.at = { x: 0, y: 0, z: 60 };
    s.people = [you, far];
    expect(s.view.spotOf(you)).toBeNull();
    await s.play(0.6);
    const spot = s.view.spotOf(you)!;
    expect(spot.inView).toBe(true);
    expect([spot.at.x, spot.at.z]).toEqual([2, 5]);
    expect(spot.at.y).toBeGreaterThan(1.8);
    expect(s.view.spotOf(far)).toBeNull();
    s.frame.at = { x: 0, y: 0, z: 190 };
    s.people = [behind];
    await s.play(0.6);
    expect(s.view.spotOf(behind)?.inView).toBe(false);
    expect(s.view.spotOf(you)).toBeNull();
    // Known, but their body has not loaded yet.
    const late = person(1, 185, { c: 1 });
    s.models.missing.add('player_soldier');
    s.people = [late];
    await s.play(0.6);
    expect(s.view.spotOf(late)).toBeNull();
    s.models.arrive('player_soldier');
    await s.play(0.6);
    expect(s.view.spotOf(late)).not.toBeNull();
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
