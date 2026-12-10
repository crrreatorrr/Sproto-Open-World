import { PACHA_TRAIT, staffHasTrait, type PachaTraitId } from '../../content/pachaTraits';
import { SPELLS, type SpellDef, type SpellId } from '../../content/spells';
import type { Action, Entity } from '../entity';

/**
 * The seven Pacha staff traits (expansion plan §6.9), through small hooks called from
 * combat/spells.ts, combat/statuses.ts, combat/hits.ts and systems/vitals.ts. A staff names its
 * trait in `ItemDef.staff.trait`; the words and numbers are in content/pachaTraits.ts. Enemies carry
 * no staff, so every hook leaves them alone. The older staffs' traits are in combat/staffTraits.ts.
 * Pure and deterministic: only the entity's own state and the tick.
 */

const has = (e: Readonly<Entity> | undefined, trait: PachaTraitId): boolean => !!e?.progress && staffHasTrait(e.progress.equipment.staff, trait);

// ---------------------------------------------------------------- Kindle, Deepfrost, Conductor

/** The changed spell definitions, made once each (the hook runs every cast tick). */
const changed = new Map<string, SpellDef>();
function memo(key: string, def: SpellDef, make: (d: SpellDef) => SpellDef): SpellDef {
  let d = changed.get(key);
  if (!d) changed.set(key, (d = make(def)));
  return d;
}

/**
 * The spell a cast uses, with the caster's trait: Kindle widens Blast's burst, Deepfrost adds Chill
 * stacks to Frost Nova, Conductor adds jumps to Chain Zap. Anything else is `def` itself.
 */
export function traitSpellDef(p: Readonly<Entity> | undefined, def: SpellDef): SpellDef {
  if (def.id === 'blast' && def.projectile?.explodeRadius !== undefined && has(p, 'kindle')) {
    return memo('kindle:blast', def, (d) => ({ ...d, projectile: { ...d.projectile!, explodeRadius: d.projectile!.explodeRadius! * PACHA_TRAIT.kindle.blastRadius } }));
  }
  if (def.id === 'frostNova' && def.status && has(p, 'deepfrost')) {
    return memo('deepfrost:frostNova', def, (d) => ({ ...d, status: { ...d.status!, stacks: d.status!.stacks + PACHA_TRAIT.deepfrost.stacks } }));
  }
  if (def.id === 'chainZap' && def.chain && has(p, 'conductor')) {
    return memo('conductor:chainZap', def, (d) => ({ ...d, chain: { ...d.chain!, jumps: d.chain!.jumps + PACHA_TRAIT.conductor.jumps } }));
  }
  return def;
}

/** Kindle: how much longer a Burn lasts when `source` set it. */
export const burnTicksMult = (source: Readonly<Entity> | undefined): number => (has(source, 'kindle') ? PACHA_TRAIT.kindle.burn : 1);

// ---------------------------------------------------------------- Lucid (and Finished Song)

/** Lucid: mana comes back this many times as fast, once the wielder has gone `quietTicks` unhurt. */
export function manaRegenMult(e: Readonly<Entity>, now: number): number {
  if (!has(e, 'lucid')) return 1;
  const hurtAt = e.combat?.hurtAt;
  return hurtAt === undefined || now - hurtAt >= PACHA_TRAIT.lucid.quietTicks ? PACHA_TRAIT.lucid.regen : 1;
}

// ---------------------------------------------------------------- Verse

/**
 * Verse: a released spell of a different element than the last one adds a step, up to the most;
 * the same element again starts over. Spells with no element (a ward, a heal) leave the row alone.
 * Without the trait the row is forgotten.
 */
export function advanceVerse(p: Entity, id: SpellId): void {
  const c = p.combat;
  if (!c) return;
  if (!has(p, 'verse')) {
    delete c.verse;
    return;
  }
  const element = SPELLS[id]?.element;
  if (!element) return;
  const v = c.verse;
  c.verse = { last: element, n: v && v.last !== element ? Math.min(PACHA_TRAIT.verse.max, v.n + 1) : 0 };
}

/** Verse: what the row multiplies spell damage by now. */
export const verseMult = (p: Readonly<Entity>): number => (has(p, 'verse') ? 1 + PACHA_TRAIT.verse.step * (p.combat?.verse?.n ?? 0) : 1);

// ---------------------------------------------------------------- Echo

/** Echo: the share of the cast's damage the repeat does. */
export const ECHO_POWER = PACHA_TRAIT.echo.power;

/**
 * Echo: the cast tick a woven spell repeats on (`delay` after the release, within the spell's
 * recovery so the cast is still running), or undefined when it doesn't repeat.
 */
export function echoAt(p: Readonly<Entity>, a: Readonly<Extract<Action, { kind: 'cast' }>>, recovery: number): number | undefined {
  return a.woven && has(p, 'echo') ? a.release + Math.min(PACHA_TRAIT.echo.delay, recovery) : undefined;
}
