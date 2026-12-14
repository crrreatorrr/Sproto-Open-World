import { RUMBLE, TRAUMA } from '../render/fx/feedback';
import type { SimEvent } from '../sim/events';

type PowerEvent = Extract<SimEvent, { type: 'power' }>;
type Rumble = { strong: number; weak: number; ms: number };

/** What a power's feedback may touch. `mine`: the local player caused it. */
export interface PowerFeedback {
  mine: boolean;
  rumble(effect: Rumble): void;
  shake(trauma: number): void;
}

/**
 * The C3 powers' rumble and camera shake. Their sounds are the combat cues'
 * (audio/cues/spells.ts, docs/audio/SOUND_ARCHITECTURE.md §3.7: one owner per moment).
 */
export function powerFeedback(e: PowerEvent, f: PowerFeedback): void {
  const { mine } = f;
  switch (e.fx) {
    case 'ward':
    case 'swarm':
    case 'bloom':
    case 'emberStart':
    case 'emberPulse':
      if (mine) f.rumble(RUMBLE.cast);
      return;
    case 'wardReflect':
      if (mine) {
        f.rumble(RUMBLE.parry);
        f.shake(TRAUMA.parry);
      }
      return;
    case 'wardBlock':
      if (mine) f.rumble(RUMBLE.block);
      return;
    case 'wall':
      if (mine) {
        f.rumble(RUMBLE.blast);
        f.shake(TRAUMA.nova);
      }
      return;
    case 'wallStun':
      f.shake(TRAUMA.heavyHit);
      if (mine) f.rumble(RUMBLE.heavyHit);
      return;
    case 'vine':
      if (mine) f.rumble(RUMBLE.zap);
      return;
    case 'surgeReady':
      if (mine) f.rumble(RUMBLE.perfectDodge);
      return;
    case 'surge':
      f.shake(TRAUMA.blast);
      if (mine) f.rumble(RUMBLE.blast);
      return;
    default:
      return;
  }
}
