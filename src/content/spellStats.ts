/**
 * The spell card's stats, out of 100 (spell attunement design). Mana use, Speed, Range and Cooldown
 * are computed from each spell's own numbers, so a retune moves the card with it; the category
 * rating is set by hand on the spell (SpellDef.category). Pure.
 */
import { POWER } from './packs/c3';
import { SPELL_CATEGORIES, SPELL_ELEMENTS, SPELLS, type SpellCategory, type SpellElement, type SpellId } from './spells';

/** The scales: what reads as 100. */
export const STAT_SCALE = {
  /** Mana: this much is 100. */
  mana: 40,
  /** Release ticks that read as 100 speed, and how much each tick slower takes off. */
  fastRelease: 4,
  perTick: 3,
  /** Reach (m) that is 100. */
  range: 30,
  /** Cooldown (s) that is 100. */
  cooldown: 22,
} as const;

export interface SpellStats {
  category: SpellCategory;
  categoryName: string;
  /** The element, for a spell that hits enemies. */
  element: SpellElement | null;
  elementName: string | null;
  /** How good it is at its category. */
  rating: number;
  /** 0–100; null when it is paid with the Surge meter instead of mana. */
  mana: number | null;
  /** The mana it costs before the staff's discount (0 for a meter spell). */
  manaCost: number;
  /** 0–100, faster is higher. */
  speed: number;
  /** 0–100, further is higher; null for a spell that works on you ("Self"). */
  range: number | null;
  /** Reach in metres (null: Self). */
  rangeM: number | null;
  /** 0–100, longer is higher. */
  cooldown: number;
  cooldownS: number;
}

const clamp100 = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));

/** How far from the caster a spell reaches (m), or null for one that works on the caster. */
export function spellReach(id: SpellId): number | null {
  const d = SPELLS[id];
  if (d.chain) return d.chain.range;
  if (d.projectile) return d.projectile.range;
  if (d.nova) return d.nova.radius;
  switch (d.effect?.kind) {
    case 'rain':
    case 'orb':
    case 'familiar':
      return d.effect.range;
    case 'teleport':
      return d.effect.distance;
    case 'shield':
      return null;
  }
  switch (id) {
    case 'vinePull': return POWER.vine.range;
    case 'emberBreath': return POWER.ember.range;
    case 'brambleWall': return POWER.wall.distance;
    case 'sproutSurge': return POWER.surge.radius;
    default: return null;
  }
}

export function spellStats(id: SpellId): SpellStats {
  const d = SPELLS[id];
  const reach = spellReach(id);
  return {
    category: d.category.kind,
    categoryName: SPELL_CATEGORIES[d.category.kind].name,
    element: d.element ?? null,
    elementName: d.element ? SPELL_ELEMENTS[d.element].name : null,
    rating: clamp100(d.category.rating),
    mana: d.meter ? null : clamp100((d.cost / STAT_SCALE.mana) * 100),
    manaCost: d.meter ? 0 : d.cost,
    speed: clamp100(100 - (d.release - STAT_SCALE.fastRelease) * STAT_SCALE.perTick),
    range: reach === null ? null : clamp100((reach / STAT_SCALE.range) * 100),
    rangeM: reach,
    cooldown: clamp100((d.cooldown / 60 / STAT_SCALE.cooldown) * 100),
    cooldownS: d.cooldown / 60,
  };
}
