import type { Entity } from '../../sim/entity';
import { isHumanoidModel } from './EnemyViews';

/**
 * Which entities are drawn by the deferred views (render/views/lateViews.ts): the bosses, their
 * hazards and shots, the Edge Warden, the Drake quests' objects, the bull, and the elite and
 * humanoid enemies (whose models load by distance anyway). None of them stands in the village at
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
  'scrapjaw', 'scrap', 'hazard_rock', 'hazard_burn', 'quarry_pillar', 'gate_barrier',
]);

/** The elites' models (EnemyBodies' BruteView); the humanoids are EnemyViews' HUMANOID_MODELS. */
export const ELITE_MODELS: ReadonlySet<string> = new Set(['brute', 'gatekeeper']);

/** `object` interactables drawn by the deferred views (BossViews' gate lock, DrakeViews' quest objects). */
export const LATE_OBJECT_MODELS: ReadonlySet<string> = new Set(['gate_lock', 'haystack', 'sheep_decoy', 'bait_post']);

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
  if (e.warden || e.mount || LATE_VIEW_MODELS.has(m) || ELITE_MODELS.has(m) || isHumanoidModel(m)) return true;
  return e.interactable?.kind === 'object' && LATE_OBJECT_MODELS.has(m);
}
