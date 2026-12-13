import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { EnemyDef, PlaceholderShape, PlaceholderSpec } from '../../src/content/enemies';
import type { Entity } from '../../src/sim/entity';
import { PlaceholderMonsterView, buildPlaceholderMonster, placeholderViewFor } from '../../src/render/views/PlaceholderMonsterView';

// The glint's star texture is drawn on a canvas; there is none under node.
vi.mock('../../src/render/fx/textures', async (orig) => {
  const THREE_ = await import('three');
  return { ...(await orig<object>()), starTexture: () => new THREE_.Texture() };
});

const SHAPES: PlaceholderShape[] = ['blob', 'biped', 'quadruped', 'floater', 'serpent', 'crystal', 'rootedPlant', 'swarmMote'];
const BODY = { radius: 0.5, height: 1.8 };

const heightOf = (o: THREE.Object3D): number => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;

describe('buildPlaceholderMonster', () => {
  for (const shape of SHAPES) {
    it(`builds a ${shape} as tall as its body`, () => {
      for (const scale of [undefined, 1.5]) {
        const g = buildPlaceholderMonster({ shape, color: 0x88aa44, scale }, BODY);
        expect(g.children.length).toBeGreaterThan(0);
        const want = BODY.height * (scale ?? 1);
        expect(Math.abs(heightOf(g) - want)).toBeLessThanOrEqual(want * 0.1);
      }
    });
  }

  it('draws each body in one mesh, and a dream creature\'s motes in one more (one draw a pass each)', () => {
    for (const shape of SHAPES) {
      const meshes: THREE.Mesh[] = [];
      buildPlaceholderMonster({ shape, color: 0x88aa44, dream: true }, BODY).traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
      expect(meshes.length, shape).toBe(2);
    }
  });

  it('crowns a boss with a ring of light', () => {
    const g = buildPlaceholderMonster({ shape: 'biped', color: 0x884444, boss: true }, BODY);
    expect(g.getObjectByName('crown')).toBeDefined();
    expect(buildPlaceholderMonster({ shape: 'biped', color: 0x884444 }, BODY).getObjectByName('crown')).toBeUndefined();
  });

  it('gives a dream creature motes and a violet emissive', () => {
    const g = buildPlaceholderMonster({ shape: 'floater', color: 0x8888cc, dream: true }, BODY);
    expect(g.getObjectByName('motes')).toBeDefined();
    let violet = false;
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.emissive && m.emissive.b > m.emissive.g && m.emissive.r > m.emissive.g && m.emissive.b > 0.2) violet = true;
    });
    expect(violet).toBe(true);
    expect(buildPlaceholderMonster({ shape: 'floater', color: 0x8888cc }, BODY).getObjectByName('motes')).toBeUndefined();
  });
});

const spec: PlaceholderSpec = { shape: 'biped', color: 0x6a8f3a };
const testDef = {
  id: 'test_placeholder', name: 'Test', model: 'placeholder', placeholder: spec, body: BODY,
  moves: [{ id: 'bite', windup: 20, active: 6, recovery: 14 }],
} as unknown as EnemyDef;

const entity = (action: unknown): Entity => ({
  id: 1, kind: 'enemy', view: { model: 'placeholder' },
  tf: { pos: { x: 0, y: 0, z: 0 }, prevPos: { x: 0, y: 0, z: 0 }, yaw: 0, prevYaw: 0, vel: { x: 0, y: 0, z: 0 } },
  body: BODY,
  combat: { action },
}) as unknown as Entity;
const attack = (t: number) => ({ kind: 'attack', move: 'bite', t });

describe('PlaceholderMonsterView', () => {
  it('squashes in the wind-up, stretches in the lunge and flattens in death', () => {
    const v = new PlaceholderMonsterView(testDef);
    v.update(entity(attack(18)), 1, 1 / 60);
    expect(v.squash.scale.y).toBeLessThan(1);
    v.update(entity(attack(22)), 1, 1 / 60);
    expect(v.squash.scale.z).toBeGreaterThan(1);
    v.update(entity({ kind: 'dead', t: 12 }), 1, 1 / 60);
    expect(v.squash.scale.y).toBeLessThan(0.6);
    v.dispose();
  });

  it('squashes when hit', () => {
    const v = new PlaceholderMonsterView(testDef);
    v.flinch();
    v.update(entity(null), 1, 1 / 60);
    v.update(entity({ kind: 'hitstun', t: 1, dur: 10, knockdown: false }), 1, 1 / 60);
    expect(v.squash.scale.y).toBeLessThan(1);
    v.dispose();
  });

  // ENM-02: Pacha's held summons (the Unsung, the Constructs) were drawn before they were called.
  it('is hidden while its enemy waits offstage (held), as EnemyBodies is', () => {
    const v = new PlaceholderMonsterView(testDef);
    const e = entity(null);
    (e as { brain?: unknown }).brain = { held: true };
    v.update(e, 1, 1 / 60);
    expect(v.root.visible).toBe(false);
    delete (e as { brain?: { held?: boolean } }).brain!.held;
    v.update(e, 1, 1 / 60);
    expect(v.root.visible).toBe(true);
    v.dispose();
  });
});

describe('placeholderViewFor', () => {
  it('gives a placeholder enemy the placeholder view, and anything else none', () => {
    expect(placeholderViewFor(testDef)).toBeInstanceOf(PlaceholderMonsterView);
    expect(placeholderViewFor({ ...testDef, model: 'brute' } as EnemyDef)).toBeNull();
    expect(placeholderViewFor(undefined)).toBeNull();
  });
});
