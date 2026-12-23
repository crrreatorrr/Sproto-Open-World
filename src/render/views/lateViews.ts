/**
 * The views code the first second of play doesn't need (the budget's "deferred world views" row,
 * scripts/check-budgets.mjs): the bosses, the Edge Warden, the Drake's flyover, the Drake and
 * quarry quests' objects, the bull, the elite, humanoid and placeholder enemies' bodies (EnemyBodies.ts,
 * PlaceholderMonsterView.ts), the C3 powers' and the statuses' visuals, the impacts and the moments of
 * light (Polish), the quests' trails, the dream's steps, and the dialogue portraits. WorldViews loads this chunk once
 * play has started, or when one of these first appears (render/views/lateViewModels.ts says which
 * entities those are).
 */
import type { AssetLoader } from '../../assets/AssetLoader';
import type { Entity } from '../../sim/entity';
import type { HitFx } from '../fx/HitFx';
import { DreamgateView } from './DreamViews';
import { MountView } from './MountView';
import { GateLockView, makeBossView } from './BossViews';
import { makeBurrowmotherView } from './BurrowmotherView';
import { drakeObjectView, makeDrakeView } from './DrakeViews';
import { EdgeWardenView } from './EdgeWardenView';
import type { EntityView } from './EnemyViews';
import { BeaconView, LeverView } from './SwitchViews';

export { DrakeFlyover } from './DrakeViews';
export { BruteView, HumanoidEnemyView } from './EnemyBodies';
export * as portrait from '../fx/portrait';
export { Footing } from './footing';
export { WardenGaze } from './wardenGaze';
export { placeholderViewFor } from './PlaceholderMonsterView';
export { ImpactFx } from '../fx/ImpactFx';
export { MomentFx } from '../fx/MomentFx';
export { QuestClues } from '../fx/questClues';
export { DreamStairsView } from './DreamViews';
export { PowerFx } from '../fx/powers';
export { StatusFx } from '../fx/StatusFx';
export { PortraitStudio } from '../PortraitStudio';

/** A boss, a boss's hazard or shot, or the Edge Warden; null for anything else. */
export function makeLateView(e: Readonly<Entity>, assets: AssetLoader, fx: HitFx | null): EntityView | null {
  if (e.warden) return new EdgeWardenView(assets, fx);
  return makeBurrowmotherView(e, assets, fx) ?? makeDrakeView(e, assets, fx) ?? makeBossView(e, assets, fx);
}

/** The bull. */
export function makeMountView(assets: AssetLoader): EntityView {
  return new MountView(assets);
}

/** An `object` interactable these views draw (the quarry's gate lock, the beacons, the levers, the Drake quests' objects); null for any other. */
export function lateObjectView(model: string, assets: AssetLoader): EntityView | null {
  if (model === 'bld_dreamgate') return new DreamgateView(assets);
  if (model === 'gate_lock') return new GateLockView();
  if (model === 'beacon') return new BeaconView();
  if (model === 'lever') return new LeverView();
  return drakeObjectView(model);
}
