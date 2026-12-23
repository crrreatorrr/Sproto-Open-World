import { GUN_PAD, KEYS, PAD, THROW_PAD } from './bindings';
import type { Input } from './Input';

/** The throw buttons this frame. */
export interface ThrowPress {
  down: boolean;
  pressed: boolean;
  next: boolean;
  /**
   * Up, but not let go: the pad's spell modifier is down with it, which makes it a spell, or the button on the
   * screen went away under the thumb.
   */
  off: boolean;
}
/** Where nothing can be thrown. */
export const NO_THROW: ThrowPress = { down: false, pressed: false, next: false, off: true };

/** Whether nothing else has the pad's throw button: one the player has bound to it wins. The view toggle does nothing. */
export function throwOnPad(gunLayout: boolean): boolean {
  const { toggleView: _, ...gun } = GUN_PAD;
  // The staff layout reads these four of the gun table as well (CommandBuilder).
  const staff = { ...PAD, swap: GUN_PAD.swapWeapon, grapple: GUN_PAD.grapple, slide: GUN_PAD.slide, dash: GUN_PAD.dash };
  return !Object.values(gunLayout ? { ...PAD, ...gun } : staff).some((b) => b.includes(THROW_PAD.throw));
}

/** Call it before the command builder reads the pad (`GamepadInput.take`). */
export function readThrow(input: Input, gunLayout: boolean): ThrowPress {
  const { pad } = input, modifier = gunLayout ? GUN_PAD.spellModifier : PAD.spellModifier;
  // With the modifier it opens the spell wheel.
  const casts = pad.isDown(modifier), free = !casts && throwOnPad(gunLayout), held = free && pad.isDown([THROW_PAD.throw]);
  const next = held && pad.wasPressed([THROW_PAD.next]);
  // Not an attack as well.
  if (next) pad.take(THROW_PAD.next);
  return {
    down: input.isDown(KEYS.throw) || held,
    pressed: input.wasPressed(KEYS.throw) || (free && pad.wasPressed([THROW_PAD.throw])),
    next: input.wasPressed(KEYS.nextThrow) || next,
    off: input.touch.takeCut(KEYS.throw) || (casts && pad.isDown([THROW_PAD.throw])),
  };
}
