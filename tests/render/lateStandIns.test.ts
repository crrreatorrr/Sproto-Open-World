import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Entity } from '../../src/sim/entity';
import { FallbackView } from '../../src/render/views/EnemyViews';
import { forgetLateViews, LATE_HAZARD_MODELS, LATE_RETRY_SEC, LATE_VIEW_MODELS, loadLateViews, needsStandIn } from '../../src/render/views/lateViewModels';

/**
 * While the deferred views (render/views/lateViews.ts) load, or after they failed, anything that
 * can hurt the player is drawn as the boot path's FallbackView, never left invisible; the real
 * views replace the stand-ins once they arrive.
 */
const load = vi.hoisted(() => ({ resolve: (_m: unknown) => {}, reject: (_e: unknown) => {}, calls: 0 }));
vi.mock('../../src/app/lazyImport', () => ({
  lazyImport: () => {
    load.calls++;
    return new Promise((res, rej) => {
      load.resolve = res;
      load.reject = rej;
    });
  },
}));
// The views' textures draw on a 2D canvas: any call is accepted, nothing is drawn.
const ctx2d: unknown = new Proxy(() => {}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : ctx2d), apply: () => undefined, set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) });
const { WorldViews } = await import('../../src/render/views/WorldViews');

const entity = (id: number, kind: Entity['kind'], model: string, extra: Partial<Entity> = {}) =>
  ({ id, kind, view: { model }, tf: { pos: { x: 0, y: 0, z: 0 } }, body: { radius: 0.5, height: 1.6 }, ...extra }) as unknown as Entity;

/** A stand-in for the deferred module: what WorldViews builds from it on arrival. */
class Fx {
  readonly root = new THREE.Group();
  onThaw?: unknown;
}
const REAL = { real: true };
const lateModule = { PowerFx: Fx, DrakeFlyover: Fx, StatusFx: Fx, QuestClues: Fx, makeLateView: () => REAL, makeMountView: () => null, lateObjectView: () => null };

interface Internals {
  make(e: Entity): unknown;
  whenLate(fn: (m: unknown) => void): void;
  preloadLate(): void;
  views: Map<number, { dispose(): void }>;
  lazyModels: Map<string, boolean>;
}
function worldViews() {
  const assets = { onRecovered: () => {} };
  const w = new WorldViews(assets as never) as unknown as Internals;
  // The bosses' own GLBs are fetched separately (LAZY_MODELS): here they have arrived.
  for (const m of ['drake', 'burrowmother', 'gatekeeper']) w.lazyModels.set(m, true);
  return w;
}

afterEach(() => {
  load.calls = 0;
  forgetLateViews();
  vi.restoreAllMocks();
});

describe('late view stand-ins', () => {
  it('every hazard the deferred views draw is on the stand-in list', () => {
    for (const m of ['hazard_burn', 'burn_glob', 'fireball', 'scrap', 'hazard_rock']) {
      expect(LATE_HAZARD_MODELS.has(m), m).toBe(true);
      expect(LATE_VIEW_MODELS.has(m), m).toBe(true);
    }
  });

  it('bosses, enemies, the Warden and hazards get a FallbackView while the deferred views are missing; harmless things wait', () => {
    const w = worldViews();
    const hostile = [
      entity(1, 'boss', 'drake'),
      entity(2, 'boss', 'burrowmother'),
      entity(3, 'enemy', 'brute', { brain: {} as Entity['brain'] }),
      entity(4, 'enemy', 'pumpkin_knight'),
      entity(5, 'warden', 'warden', { warden: {} as Entity['warden'] }),
      ...[...LATE_HAZARD_MODELS].map((m, i) => entity(10 + i, m === 'hazard_burn' || m === 'hazard_rock' ? 'area' : 'projectile', m)),
    ];
    for (const e of hostile) expect(w.make(e), e.view.model).toBeInstanceOf(FallbackView);
    expect(load.calls).toBe(1);
    // A quest object and the bull hurt nobody: they appear when the views do.
    expect(w.make(entity(30, 'interactable', 'gate_lock', { interactable: { kind: 'object' } as Entity['interactable'] }))).toBeNull();
    expect(w.make(entity(31, 'mount', 'bull', { mount: {} as Entity['mount'] }))).toBeNull();
  });

  it('the stand-ins are dropped when the deferred views arrive, so the real ones are made next frame', async () => {
    const w = worldViews();
    const e = entity(1, 'boss', 'drake');
    const v = w.make(e) as FallbackView;
    expect(v).toBeInstanceOf(FallbackView);
    w.views.set(e.id, v);
    const other = { dispose: vi.fn() };
    w.views.set(99, other);
    const dispose = vi.spyOn(v, 'dispose');
    load.resolve(lateModule);
    await new Promise((r) => setTimeout(r, 0));
    expect(dispose).toHaveBeenCalled();
    expect(w.views.has(e.id)).toBe(false);
    // Views that aren't stand-ins stay.
    expect(w.views.get(99)).toBe(other);
    expect(other.dispose).not.toHaveBeenCalled();
    expect(w.make(e)).toBe(REAL);
  });

  it("an enemy built from primitives stands in too, and the dream's steps, beacons and levers wait", () => {
    const w = worldViews();
    expect(w.make(entity(1, 'enemy', 'placeholder'))).toBeInstanceOf(FallbackView);
    expect(w.make(entity(2, 'interactable', 'dream_stairs'))).toBeNull();
    for (const m of ['beacon', 'lever']) expect(w.make(entity(3, 'interactable', m, { interactable: { kind: 'object' } as Entity['interactable'] })), m).toBeNull();
  });

  it("whenLate hands over the deferred code once it is here, and only once (Polish's impacts and moments)", async () => {
    const w = worldViews();
    const early = vi.fn(), late = vi.fn();
    w.whenLate(early);
    expect(load.calls).toBe(0);
    w.preloadLate();
    expect(early).not.toHaveBeenCalled();
    load.resolve(lateModule);
    await new Promise((r) => setTimeout(r, 0));
    expect(early.mock.calls).toEqual([[lateModule]]);
    w.whenLate(late);
    expect(late.mock.calls).toEqual([[lateModule]]);
  });

  it('a failed load keeps the stand-ins', async () => {
    const w = worldViews();
    const e = entity(1, 'enemy', 'gatekeeper', { brain: {} as Entity['brain'] });
    w.views.set(e.id, w.make(e) as FallbackView);
    load.reject(new Error('offline'));
    await new Promise((r) => setTimeout(r, 0));
    expect(w.views.get(e.id)).toBeInstanceOf(FallbackView);
    expect(w.make(e)).toBeInstanceOf(FallbackView);
  });

  it('WorldViews and the portraits share one load of the chunk, and a failed round waits a minute', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const w = worldViews();
    w.make(entity(1, 'boss', 'drake'));
    const portraits = loadLateViews();
    expect(load.calls).toBe(1);
    load.reject(new Error('gone'));
    await expect(portraits).rejects.toThrow('gone');
    // Every frame asks; nothing is fetched again (the Reload notice is up) until the minute is over.
    now += (LATE_RETRY_SEC - 1) * 1000;
    w.make(entity(1, 'boss', 'drake'));
    await expect(loadLateViews()).rejects.toThrow('gone');
    expect(load.calls).toBe(1);
    now += 2000;
    w.make(entity(1, 'boss', 'drake'));
    const again = loadLateViews();
    expect(load.calls).toBe(2);
    load.resolve(lateModule);
    await expect(again).resolves.toBe(lateModule);
  });

  it('needsStandIn is false for harmless late entities', () => {
    expect(needsStandIn(entity(1, 'interactable', 'gate_lock'))).toBe(false);
    expect(needsStandIn(entity(2, 'mount', 'bull'))).toBe(false);
    expect(needsStandIn(entity(3, 'interactable', 'quarry_pillar'))).toBe(false);
  });
});
