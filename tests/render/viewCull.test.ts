import { describe, expect, it } from 'vitest';
import type { Entity } from '../../src/sim/entity';
import { CORPSE_TICKS, SHADOW_OFF_RANGE, SHADOW_ON_RANGE, VIEW_DROP_RANGE, VIEW_MAKE_RANGE, castsShadow, wantsView } from '../../src/render/views/viewCull';

const at = (x: number, extra: Partial<Entity> = {}): Entity => ({
  id: 1, kind: 'enemy', view: { model: 'grunt' },
  tf: { pos: { x, y: 0, z: 0 }, prevPos: { x, y: 0, z: 0 }, yaw: 0, prevYaw: 0, vel: { x: 0, y: 0, z: 0 } },
  ...extra,
});
const brain = { brain: { def: 'grunt', camp: 'c' } } as unknown as Partial<Entity>;
const player = at(0, { kind: 'player' });

describe('wantsView', () => {
  it('makes an enemy view inside the make range only', () => {
    expect(wantsView(at(VIEW_MAKE_RANGE - 1, brain), player, false)).toBe(true);
    expect(wantsView(at(VIEW_MAKE_RANGE + 1, brain), player, false)).toBe(false);
  });

  it('keeps an existing view until the drop range', () => {
    expect(wantsView(at(VIEW_DROP_RANGE - 1, brain), player, true)).toBe(true);
    expect(wantsView(at(VIEW_DROP_RANGE + 1, brain), player, true)).toBe(false);
  });

  it('keeps Condor throughout the call area and drops the patrol beyond the village', () => {
    const bird = at(40, { kind: 'npc', npc: { id: 'condor', flight: {
      home: { x: 0, y: 21, z: 0 }, until: 0, cooldown: 0, talking: false,
    } } });
    expect(wantsView(bird, at(-40), false)).toBe(true);
    expect(wantsView(bird, at(55), false)).toBe(false);
    expect(wantsView(bird, at(55), true)).toBe(true);
    expect(wantsView(bird, at(66), true)).toBe(false);
    bird.npc!.flight!.visitor = player.id;
    expect(wantsView(bird, at(66), false)).toBe(true);
  });

  it('waits for anything not set down yet, near or far', () => {
    expect(wantsView(at(1, { ...brain, settle: true }), player, false)).toBe(false);
    expect(wantsView(at(1, { kind: 'npc', settle: true }), player, false)).toBe(false);
  });

  it('draws settled villagers, objects and pickups by the same ranges as enemies', () => {
    // A tour of the map settles every chest, shrine and villager it passes; drawn however far, they
    // took the village view past its draw-call budget (camps e2e, orchard_barn_path: 244).
    for (const extra of [{ kind: 'npc' }, { kind: 'interactable', interactable: { kind: 'chest' } }, { kind: 'interactable', interactable: { kind: 'object' }, view: { model: 'haystack' } }, { kind: 'pickup' }] as Partial<Entity>[]) {
      expect(wantsView(at(VIEW_MAKE_RANGE - 1, extra), player, false), extra.kind).toBe(true);
      expect(wantsView(at(VIEW_MAKE_RANGE + 1, extra), player, false), extra.kind).toBe(false);
      expect(wantsView(at(VIEW_DROP_RANGE - 1, extra), player, true), extra.kind).toBe(true);
      expect(wantsView(at(VIEW_DROP_RANGE + 1, extra), player, true), extra.kind).toBe(false);
      expect(wantsView(at(5000, extra), player, true), extra.kind).toBe(false);
    }
  });

  it('keeps drawing what has a reach of its own however far: portals, shrines, the beacon, mounts and projectiles', () => {
    expect(wantsView(at(5000, { kind: 'interactable', interactable: { kind: 'portal' } } as Partial<Entity>), player, true)).toBe(true);
    expect(wantsView(at(5000, { kind: 'interactable', interactable: { kind: 'shrine' } } as Partial<Entity>), player, false)).toBe(true);
    expect(wantsView(at(5000, { kind: 'interactable', interactable: { kind: 'object' }, view: { model: 'beacon' } } as Partial<Entity>), player, true)).toBe(true);
    expect(wantsView(at(5000, { kind: 'mount' }), player, true)).toBe(true);
    expect(wantsView(at(5000, { kind: 'projectile' }), player, true)).toBe(true);
  });

  it('drops a dead camp enemy once its corpse has faded', () => {
    const dead = (t: number) => ({ ...brain, combat: { action: { kind: 'dead', t } } }) as unknown as Partial<Entity>;
    expect(wantsView(at(1, dead(CORPSE_TICKS)), player, true)).toBe(true);
    expect(wantsView(at(1, dead(CORPSE_TICKS + 1)), player, true)).toBe(false);
  });
});

describe('enemy shadows', () => {
  it('near enemies cast one, far ones do not, with a gap so nothing flickers', () => {
    expect(castsShadow(at(SHADOW_ON_RANGE - 1, brain), player, false)).toBe(true);
    expect(castsShadow(at(SHADOW_ON_RANGE + 1, brain), player, false)).toBe(false);
    expect(castsShadow(at(SHADOW_ON_RANGE + 1, brain), player, true)).toBe(true);
    expect(castsShadow(at(SHADOW_OFF_RANGE + 1, brain), player, true)).toBe(false);
  });

  it('a boss always casts one', () => {
    expect(castsShadow(at(100, { ...brain, boss: {} } as Partial<Entity>), player, false)).toBe(true);
  });
});
