import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { makeDissolvable } from '../../src/render/fx/dissolve';
import { HubLooks, type LooksFrame, type WornLooks } from '../../src/render/looks/HubLooks';
import { KennelPup } from '../../src/render/looks/KennelPup';
import { WarlockRobe } from '../../src/render/looks/WarlockRobe';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { BTN } from '../sim/combatHelpers';
import { makeWorld, scripted } from '../sim/helpers';

/** The looks an account wears from other games (src/render/looks/). */

const ALL: WornLooks = { trail: 'hpos_speed_trail', pet: 'pet_kennel_pup', outfit: 'duel_warlock_robe' };
const NONE: WornLooks = { trail: null, pet: null, outfit: null };
const compile = async () => {};
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

/** A body as the game has one: a skinned mesh on named bones, in a painted material of its own. */
function body(names: readonly string[], joints: ArrayLike<number>, weights: ArrayLike<number>): { root: THREE.Group; mesh: THREE.SkinnedMesh } {
  const g = new THREE.BufferGeometry(), n = weights.length / 4;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(joints), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(weights), 4));
  g.setIndex([0, 0, 0]);
  const m = new THREE.MeshStandardMaterial({ color: 0xaabbcc });
  makeDissolvable(m);
  const mesh = new THREE.SkinnedMesh(g, m);
  const bones = names.map((name) => Object.assign(new THREE.Bone(), { name }));
  mesh.add(...bones);
  mesh.bind(new THREE.Skeleton(bones));
  const root = new THREE.Group();
  root.add(new THREE.Group().add(mesh));
  return { root, mesh };
}
const simple = () => body(['Hips', 'Head'], [0, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]);

function frame(player: Readonly<Entity>, root: THREE.Object3D, over: Partial<LooksFrame> = {}): LooksFrame {
  return { body: root, bodyShown: true, player, fighting: false, camera: new THREE.Vector3(0, 60, 0), ground: () => 0, water: 0, dt: 1 / 60, ...over };
}
/** Only what the looks read of a player. */
const runner = (speed: number, over: object = {}) => ({ loco: { grounded: true, speed }, ...over }) as unknown as Readonly<Entity>;

describe('hub looks leave the simulation and the save alone', () => {
  /** A run with jumps, and a fight, tick by tick; `worn` is drawn as the App draws it. */
  async function play(worn: WornLooks | null): Promise<{ hashes: number[]; save: string; fought: boolean }> {
    const w: SimWorld = await makeWorld();
    const { x, y, z } = w.playerEntity(0)!.tf.pos;
    w.spawnEnemy('grunt', { x: x + 2, y, z: z + 5 }, Math.PI);
    const looks = worn && new HubLooks(compile);
    const { root } = simple();
    new THREE.Scene().add(root);
    const hashes: number[] = [];
    let fought = false;
    for (let i = 0; i < 900; i++) {
      const c = scripted(i);
      if (i > 250 && i % 24 === 0) c.pressed = c.held |= BTN.light;
      w.tick(new Map([[0, c]]));
      const p = w.playerEntity(0)!;
      if (looks && i % 3 !== 1) {
        root.position.copy(p.tf.pos as THREE.Vector3);
        root.rotation.y = p.tf.yaw;
        looks.frame(worn, frame(p, root, { fighting: w.view().gearLocked(0), dt: 1 / 40 }));
        if (i === 10) await settle();
        if (i === 600) looks.dispose();
      }
      fought ||= w.view().gearLocked(0);
      hashes.push(w.hash());
    }
    const save = JSON.stringify(w.toSave({ savedAt: 'now', build: 'test', region: 'test' }));
    w.dispose();
    return { hashes, save, fought };
  }

  it('a run and a fight hash the same on every tick with and without them, and save the same', async () => {
    const bare = await play(null), dressed = await play(ALL);
    expect(dressed.hashes).toEqual(bare.hashes);
    expect(dressed.save).toBe(bare.save);
    expect(bare.fought).toBe(true);
    expect(new Set(bare.hashes).size).toBeGreaterThan(800);
    for (const id of Object.values(ALL)) expect(dressed.save).not.toContain(id);
  });
});

describe('the looks', () => {
  it('are drawn while worn, only once their shaders are made, and gone when taken off', async () => {
    const scene = new THREE.Scene(), { root, mesh } = simple();
    const { geometry, material } = mesh;
    scene.add(root);
    let made = () => {};
    const looks = new HubLooks(() => new Promise<void>((r) => (made = ((before) => () => (before(), r()))(made))));
    for (let i = 0; i < 40; i++) {
      root.position.z += 0.13;
      looks.frame(ALL, frame(runner(7.8), root));
    }
    expect(scene.children).toHaveLength(1);
    made();
    await settle();
    for (let i = 0; i < 40; i++) {
      root.position.z += 0.13;
      looks.frame(ALL, frame(runner(7.8), root));
    }
    expect(scene.children.map((o) => o.name || o.children.at(-1)?.name)).toEqual(expect.arrayContaining(['look:speed-trail', 'look:kennel-pup']));
    expect(looks.shown).toEqual({ trail: true, pup: true, robe: true });
    expect(mesh.geometry).not.toBe(geometry);
    looks.frame(NONE, frame(runner(7.8), root));
    expect(scene.children).toHaveLength(1);
    expect(looks.shown).toEqual({ trail: false, pup: false, robe: false });
    // The robe is in the body's own mesh: without it the body is as it was.
    expect(mesh.geometry).toBe(geometry);
    expect(mesh.material).toBe(material);
  });

  it('go along into another room', async () => {
    const { root } = simple(), world = new THREE.Scene().add(root), looks = new HubLooks(compile);
    looks.frame(ALL, frame(runner(0), root));
    await settle();
    looks.frame(ALL, frame(runner(0), root));
    const room = new THREE.Scene().add(root);
    looks.frame(ALL, frame(runner(0), root));
    expect([world.children.length, room.children.length]).toEqual([0, 3]);
    looks.dispose();
    expect(room.children).toHaveLength(1);
  });

  it('free all they made when the session ends', async () => {
    const { root } = simple(), scene = new THREE.Scene().add(root), looks = new HubLooks(compile);
    looks.frame(ALL, frame(runner(0), root));
    await settle();
    looks.frame(ALL, frame(runner(0), root));
    const freed = vi.fn(), made: THREE.EventDispatcher<{ dispose: object }>[] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) made.push(m.geometry as never, m.material as never);
    });
    for (const thing of made) thing.addEventListener('dispose', freed);
    looks.dispose();
    // The trail's, the pup's and the robe's geometry and material.
    expect(freed).toHaveBeenCalledTimes(6);
  });

  it('the trail shows only behind someone who runs on the ground, in sight', async () => {
    const seen = async (player: Readonly<Entity>, over: Partial<LooksFrame> = {}) => {
      const { root } = simple(), looks = new HubLooks(compile);
      new THREE.Scene().add(root);
      looks.frame(ALL, frame(player, root, over));
      await settle();
      for (let i = 0; i < 60; i++) {
        root.position.z += player.loco!.speed / 60;
        looks.frame(ALL, frame(player, root, over));
      }
      return looks.shown.trail;
    };
    expect(await seen(runner(7.8))).toBe(true);
    expect(await seen(runner(5.2))).toBe(true);
    expect(await seen(runner(2))).toBe(false);
    expect(await seen(runner(7.8, { loco: { grounded: false, speed: 7.8 } }))).toBe(false);
    expect(await seen(runner(14, { riding: { state: 'riding' } }))).toBe(false);
    expect(await seen(runner(7.8), { bodyShown: false })).toBe(false);
  });

  it('are drawn before the telegraphs, the shots and the sparks, and never write over them', async () => {
    const { root } = simple(), scene = new THREE.Scene().add(root), looks = new HubLooks(compile);
    looks.frame(ALL, frame(runner(0), root));
    await settle();
    looks.frame(ALL, frame(runner(0), root));
    const trail = scene.getObjectByName('look:speed-trail') as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    expect(trail.renderOrder).toBeLessThan(2);
    expect(trail.material.depthWrite).toBe(false);
  });
});

describe('the Kennel Pup', () => {
  const camera = { x: 0, y: 2.5, z: -5 };
  function walk(pup: KennelPup, at: THREE.Vector3, seconds: number, speed: number, over: object = {}): void {
    for (let i = 0; i < seconds * 60; i++) {
      at.z += speed / 60;
      pup.update({ at, yaw: 0, grounded: true, mounted: false, fighting: false, camera: { x: at.x, y: at.y + 2.5, z: at.z - 9 }, ground: () => 0, water: 0, dt: 1 / 60, ...over });
    }
  }

  it('keeps up at every pace, a gallop too, and stays behind', () => {
    for (const [speed, mounted] of [[1.5, false], [5.2, false], [7.8, false], [15, true]] as const) {
      const pup = new KennelPup(), at = new THREE.Vector3();
      walk(pup, at, 5, speed, { mounted });
      const gap = at.z - pup.root.position.z;
      expect(gap, `${speed} m/s`).toBeGreaterThan(1);
      expect(gap, `${speed} m/s`).toBeLessThan(mounted ? 6 : 3);
      expect(pup.root.visible).toBe(true);
    }
  });

  it('goes only where its owner went: round a corner, not across it', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 2, 5);
    const corner = at.z;
    let cut = 0;
    for (let i = 0; i < 90; i++) {
      at.x += 5 / 60;
      pup.update({ at, yaw: Math.PI / 2, grounded: true, mounted: false, fighting: false, camera: { x: 99, y: 9, z: 0 }, ground: () => 0, water: 0, dt: 1 / 60 });
      const { x, z } = pup.root.position;
      cut = Math.max(cut, Math.min(Math.abs(x), Math.abs(z - corner)));
    }
    expect(cut).toBeLessThan(0.6);
  });

  it('appears beside its owner after a journey, instead of running across the map', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 2, 5);
    at.set(400, 20, -300);
    walk(pup, at, 1 / 60, 0, { ground: () => null });
    expect(pup.root.position.distanceTo(at)).toBeLessThan(1);
  });

  it('in a fight keeps well back and is never between the eye and the player', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 4, 5);
    expect(pup.root.visible).toBe(true);
    walk(pup, at, 0.5, 0, { fighting: true });
    expect(pup.root.visible).toBe(false);
    walk(pup, at, 4, 0, { fighting: true });
    expect(pup.behind).toBeGreaterThan(5);
    // Seen from the front it is behind the player: there it may show.
    walk(pup, at, 1, 0, { fighting: true, camera: { x: 0, y: 2.5, z: at.z + 6 } });
    expect(pup.root.visible).toBe(true);
    walk(pup, at, 3, 0);
    expect(pup.behind).toBeLessThan(2.5);
  });

  it('does not fill the view when the camera is on top of it', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 3, 0, { camera });
    const { x, y, z } = pup.root.position;
    walk(pup, at, 0.1, 0, { camera: { x: x + 0.5, y: y + 0.5, z } });
    expect(pup.root.visible).toBe(false);
  });

  it('walks through a puddle and swims where it is deep, its back above the water', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 3, 2, { water: 0.2 });
    expect(pup.root.position.y).toBeCloseTo(0, 2);
    walk(pup, at, 3, 2, { water: 1.2 });
    expect(1.2 - pup.root.position.y).toBeCloseTo(0.3, 1);
  });

  it('waits out of sight while its owner flies away, and is beside them where they land', () => {
    const pup = new KennelPup(), at = new THREE.Vector3();
    walk(pup, at, 2, 5);
    at.y = 30;
    walk(pup, at, 1, 5, { grounded: false });
    expect(pup.root.visible).toBe(false);
    walk(pup, at, 5, 12, { grounded: false });
    at.y = 0;
    walk(pup, at, 1, 0);
    expect(pup.root.visible).toBe(true);
    expect(pup.root.position.distanceTo(at)).toBeLessThan(3);
  });
});

describe('the Warlock Robe', () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

  it.each(['player', 'soldier', 'pepe_warrior', 'pepe_player'])('fits %s: the clothes take it, the face and the hands do not', async (file) => {
    await MeshoptDecoder.ready;
    const doc = await io.read(`public/assets/models/characters/${file}.glb`);
    const node = doc.getRoot().listNodes().find((n) => n.getSkin() && n.getMesh())!;
    const prim = node.getMesh()!.listPrimitives()[0];
    const joints: number[] = [], weights: number[] = [], names = node.getSkin()!.listJoints().map((j) => THREE.PropertyBinding.sanitizeNodeName(j.getName()));
    const J = prim.getAttribute('JOINTS_0')!, W = prim.getAttribute('WEIGHTS_0')!;
    for (let i = 0; i < J.getCount(); i++) {
      joints.push(...J.getElement(i, []));
      weights.push(...W.getElement(i, []));
    }
    const { root, mesh } = body(names, joints, weights);
    const robe = new WarlockRobe(compile);
    robe.update(root);
    await settle();
    const share = mesh.geometry.getAttribute('color');
    /** The mean tint of the vertices a bone holds most. */
    const on = (bone: RegExp) => {
      let sum = 0, n = 0;
      for (let v = 0; v < J.getCount(); v++) {
        let most = 0;
        for (let k = 1; k < 4; k++) if (weights[v * 4 + k] > weights[v * 4 + most]) most = k;
        if (!bone.test(names[joints[v * 4 + most]])) continue;
        sum += share.getX(v);
        n++;
      }
      expect(n, `${file} has ${bone}`).toBeGreaterThan(10);
      return sum / n;
    };
    for (const cloth of [/spine/i, /hips$/i, /leftarm$/i, /rightupleg$/i]) expect(on(cloth), String(cloth)).toBeGreaterThan(0.9);
    // A cuff is held by the hand as well.
    for (const [bare, most] of [[/head$/i, 0.1], [/lefthand/i, 0.25], [/righthand/i, 0.25]] as const) expect(on(bare), String(bare)).toBeLessThan(most);
  });

  it('keeps the flashes and the statuses of the body under it', async () => {
    const { root, mesh } = simple(), own = mesh.material as THREE.MeshStandardMaterial;
    new WarlockRobe(compile).update(root);
    await settle();
    own.emissive.setRGB(1, 0.5, 0);
    expect((mesh.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(own.emissive.getHex());
    expect(mesh.material).not.toBe(own);
    expect((mesh.material as THREE.Material).customProgramCacheKey()).not.toBe(own.customProgramCacheKey());
  });

  it('shares the body\'s buffers, and gives everything back when it comes off', async () => {
    const { root, mesh } = simple(), bare = mesh.geometry, own = mesh.material;
    const robe = new WarlockRobe(compile);
    robe.update(root);
    await settle();
    const robed = mesh.geometry;
    expect(robed).not.toBe(bare);
    expect(robed.getAttribute('position')).toBe(bare.getAttribute('position'));
    // three.js frees every buffer a freed geometry still has: only the robe's own may be among them.
    let freed: string[] = [];
    robed.addEventListener('dispose', () => (freed = [...Object.keys(robed.attributes), ...(robed.index ? ['index'] : [])]));
    robe.takeOff();
    expect(freed).toEqual(['color']);
    expect([mesh.geometry, mesh.material]).toEqual([bare, own]);
  });

  it('dresses a body whose download was repeated', async () => {
    const { root, mesh } = simple(), next = simple(), robe = new WarlockRobe(compile);
    robe.update(root);
    await settle();
    root.remove(...root.children);
    root.add(...next.root.children);
    robe.update(root);
    await settle();
    expect(next.mesh.geometry.getAttribute('color')).toBeDefined();
    expect(mesh.geometry.getAttribute('color')).toBeUndefined();
  });

  it('a stand-in without the skeleton goes without', () => {
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    const robe = new WarlockRobe(compile);
    robe.update(root);
    expect(robe.shown).toBe(false);
  });
});
