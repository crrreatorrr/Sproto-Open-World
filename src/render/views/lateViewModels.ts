import { lazyImport } from '../../app/lazyImport';
import type { Entity } from '../../sim/entity';
import { isHumanoidModel } from './EnemyViews';

/**
 * Which entities are drawn by the deferred views (render/views/lateViews.ts): the bosses, their
 * hazards and shots, the Edge Warden, the Drake quests' objects, the bull, and the elite, humanoid
 * and placeholder enemies (the first two's models load by distance anyway). None of them stands in the village at
 * the start, so their code loads once play has started (App.startLateLoads); one that shows up
 * sooner waits a few frames undrawn, as a lazy model does.
 * tests/render/lateViews.test.ts keeps these lists in step with the views' own dispatch.
 */
export const LATE_VIEW_MODELS: ReadonlySet<string> = new Set([
  // BurrowmotherView.ts
  'burrowmother', 'burn_glob',
  // DrakeViews.ts
  'drake', 'fireball',
  // BossViews.ts
  'scrapjaw', 'scrap', 'hazard_rock', 'hazard_burn', 'quarry_pillar', 'gate_barrier', 'pacha_root_wall',
]);

/** The elites' models (EnemyBodies' BruteView); the humanoids are EnemyViews' HUMANOID_MODELS. */
export const ELITE_MODELS: ReadonlySet<string> = new Set(['brute', 'gatekeeper']);

/** The model of every enemy built from primitives (PlaceholderMonsterView). */
export const PLACEHOLDER_MODEL = 'placeholder';
/** The dream's own steps (DreamViews). */
export const DREAM_STAIRS_MODEL = 'dream_stairs';

/** `object` interactables drawn by the deferred views (BossViews' gate lock, SwitchViews' beacons and levers, DrakeViews' quest objects). */
export const LATE_OBJECT_MODELS: ReadonlySet<string> = new Set(['bld_dreamgate', 'gate_lock', 'beacon', 'lever', 'haystack', 'sheep_decoy', 'bait_post']);

/** The deferred views' hazards and shots that hurt (BossViews, DrakeViews, BurrowmotherView). */
export const LATE_HAZARD_MODELS: ReadonlySet<string> = new Set(['hazard_burn', 'hazard_rock', 'burn_glob', 'fireball', 'scrap']);

/**
 * While the deferred views load (or after they failed), this one is drawn as the boot path's
 * FallbackView rather than not at all: anything that can hurt the player is never invisible.
 */
export function needsStandIn(e: Readonly<Entity>): boolean {
  return e.kind === 'enemy' || e.kind === 'boss' || !!e.brain || !!e.warden || LATE_HAZARD_MODELS.has(e.view.model);
}

/** Is this entity drawn by the deferred views? */
export function needsLateView(e: Readonly<Entity>): boolean {
  const m = e.view.model;
  if (e.warden || e.mount || LATE_VIEW_MODELS.has(m) || ELITE_MODELS.has(m) || m === PLACEHOLDER_MODEL || m === DREAM_STAIRS_MODEL || isHumanoidModel(m)) return true;
  return e.interactable?.kind === 'object' && LATE_OBJECT_MODELS.has(m);
}

/** After a round of fresh-URL tries failed (and the Reload notice is up), the next round waits this long. */
export const LATE_RETRY_SEC = 60;
let lateLoad: Promise<typeof import('./lateViews')> | null = null;
let lateFailedAt = -Infinity;

/**
 * The deferred views' chunk, one load for every caller (WorldViews, App's portraits), so one page
 * gets one copy of it even when a retry fetched it under a fresh URL. A failed round is answered
 * from memory for LATE_RETRY_SEC, then tried again.
 */
export function loadLateViews(): Promise<typeof import('./lateViews')> {
  if (lateLoad && lateFailedAt > -Infinity && performance.now() - lateFailedAt >= LATE_RETRY_SEC * 1000) {
    // The last round failed long enough ago: a new one.
    lateLoad = null;
    lateFailedAt = -Infinity;
  }
  lateLoad ??= lazyImport(() => import('./lateViews'), { label: 'the enemy and boss views', stem: 'lateViews' }).catch((err: unknown) => {
    lateFailedAt = performance.now();
    throw err;
  });
  return lateLoad;
}

/** Tests: forget the load. */
export function forgetLateViews(): void {
  lateLoad = null;
  lateFailedAt = -Infinity;
}
