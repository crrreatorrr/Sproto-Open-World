/**
 * The deferred chunk's entry (render/placeholderLoader.ts loads it after Play): everything that draws
 * or plays a Pacha expansion placeholder, with the registry behind them (content/expansionAssets.ts),
 * and the expansion's ambient crowd (figures built from primitives; WorldSession starts it after Play).
 */
export { playExpansionSound, expansionSoundPlan } from '../audio/expansionSounds';
export { placeholderPropId } from '../content/expansionAssets';
export { AmbientCrowd } from '../world/AmbientCrowd';
export { itemIconHtml } from '../ui/expansionIcons';
export { placeholderPropScene, tintStaff } from '../world/placeholderProps';
export { expansionFx } from './fx/expansionFx';
export { chestLook, expansionView, useViewKit } from './views/expansionViews';
