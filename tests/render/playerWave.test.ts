import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { PlayerView } from '../../src/render/views/PlayerView';
import type { Entity } from '../../src/sim/entity';

/** The player's own wave at another one (src/app/greeting.ts): a picture over the arms, which anything the arms have to do ends. */
const DT = 1 / 60;

async function stand(weapon: 'staff_sproto' | 'gun_mg' = 'staff_sproto', names = ['idle', 'walk', 'run', 'jump', 'ride', 'mount', 'block', 'hold', 'aim', 'shoot', 'reload', 'attack_light1', 'victory']) {
  const body = new THREE.Group(), hips = new THREE.Bone(), spine = new THREE.Bone(), socket = new THREE.Object3D();
  hips.name = 'Hips';
  spine.name = 'Spine';
  socket.name = 'socket_staff';
  body.add(hips.add(spine.add(socket)));
  const clips = names.map((n) => new THREE.AnimationClip(n, 1, [hips, spine].map((b) => new THREE.VectorKeyframeTrack(`${b.name}.position`, [0, 1], [0, 0, 0, 0, 0, 0]))));
  const assets = { onRecovered: () => () => {}, instance: async (key: string) => ({ root: key === 'player' ? body : new THREE.Group(), clips: key === 'player' ? clips : [], real: true, dispose() {} }) };
  const view = new PlayerView(assets as unknown as AssetLoader);
  await view.load(weapon);
  const pos = { x: 0, y: 0, z: 0 };
  const player = { id: 1, tf: { pos, prevPos: pos, yaw: 0, prevYaw: 0, vel: { ...pos } }, loco: { grounded: true, speed: 0, sprinting: false } } as unknown as Entity;
  const play = (seconds: number, over: Partial<Entity> = {}) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) view.update({ ...player, ...over }, 1, DT);
    return view.animator!.upperClip;
  };
  play(0.1);
  return { view, play };
}

describe("the player's own wave", () => {
  /** The glow on the body draws its star on a canvas. */
  const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) });
  beforeAll(() => void vi.stubGlobal('document', { createElement: canvas }));
  afterAll(() => void vi.unstubAllGlobals());

  it('goes over the arms once, standing or running, and then they do as before', async () => {
    const { view, play } = await stand();
    expect(play(0.1)).toBeNull();
    view.wave();
    expect([play(0.1), view.animator!.currentClip]).toEqual(['victory', 'idle']);
    expect([play(0.5, { loco: { grounded: true, speed: 5, sprinting: false } as Entity['loco'] }), view.animator!.currentClip]).toEqual(['victory', 'run']);
    expect(play(0.6)).toBeNull();
  });

  it('is over with a guard, a blow, or getting on the bull, and does not go on after it', async () => {
    for (const over of [{ combat: { action: { kind: 'block', t: 3 } } }, { combat: { action: { kind: 'hitstun', t: 1, dur: 9 } } }, { riding: { state: 'riding', mount: 'bull' } }] as unknown as Partial<Entity>[]) {
      const { view, play } = await stand();
      view.wave();
      play(0.2);
      expect(play(0.05, over)).not.toBe('victory');
      expect(play(0.2)).toBeNull();
    }
  });

  it('is over with a shot, a reload or the sights of a gun, which it leaves in the hand', async () => {
    for (const now of [(v: PlayerView) => v.fired(), (v: PlayerView) => void (v.input = { ...v.input, reloadTicks: 40 }), (v: PlayerView) => void (v.input = { ...v.input, ads: true })]) {
      const { view, play } = await stand('gun_mg');
      expect(play(0.1)).toBe('hold');
      view.wave();
      expect(play(0.2)).toBe('victory');
      now(view);
      expect(play(DT)).not.toBe('victory');
      view.input = { ...view.input, reloadTicks: 0, ads: false };
      expect(play(1.5)).toBe('hold');
    }
  });

  it('is nothing on a body without the clip', async () => {
    const { view, play } = await stand('staff_sproto', ['idle', 'walk']);
    view.wave();
    expect(play(0.1)).toBeNull();
  });
});
