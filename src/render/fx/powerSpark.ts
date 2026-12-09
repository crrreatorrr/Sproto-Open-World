import type { SpellId } from '../../content/spells';
import type { SparkStyle } from './HitFx';

/** The hit sparks of a power's damage (null: the spell's usual arcane spark). */
export function powerSpark(spell: SpellId): SparkStyle | null {
  switch (spell) {
    case 'emberBreath':
      return 'fire';
    case 'staticSnare':
      return 'shock';
    case 'brambleWall':
    case 'vinePull':
      return 'normal';
    default:
      return null;
  }
}

/** Damage that ticks over and over: it sounds softer and doesn't shake the camera each time. */
export const isSoftPowerHit = (move: string): boolean => move === 'emberBreath' || move === 'brambleWall';
