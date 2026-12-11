import { GUN_ITEMS } from '../../content/classes';
import { SPELLS, WOVEN, type SpellId } from '../../content/spells';
import type { Entity } from '../entity';
import type { GunRuntimeState } from './ballistics';
import type { CombatCtx } from './playerCombat';
import { spellCost } from './spells';

/**
 * Gunfire in Pacha (expansion plan §6.3, owner question 2). Pacha's creatures are warded, so a gun's
 * rounds would do a tenth: there the trigger casts instead. A rocket gun casts Blast, a slug gun
 * Static Snare, every other gun the Arcane Bolt. The cast goes through the normal cast path (the
 * action `advanceCast` releases, aimed as a staff's cast is), so its hit is a spell's: full damage
 * on a warded foe, and a kill counts for Magic Mastery. It costs that spell's mana and cooldown,
 * learned or not, and the gun neither fires, reloads nor zooms. Leaving Pacha, the gun is as it was.
 */

/** The spell a gun's trigger casts in Pacha. */
export function pachaGunSpell(itemId: string): SpellId {
  const look = GUN_ITEMS[itemId]?.gun?.look;
  return look === 'rocket' ? 'blast' : look === 'slug' ? 'staticSnare' : 'bolt';
}

/**
 * One tick of a gun held in Pacha. `pressed` is the trigger going down this tick, `held` the
 * trigger down at all (either already gated on the player being free to act). Holding the trigger
 * casts again whenever the last cast is over and the spell is off cooldown; only a press reports a
 * cooldown or too little mana, so a held trigger doesn't repeat the refusal every tick. True when
 * a cast started.
 */
export function pachaGunTick(ctx: CombatCtx, p: Entity, itemId: string, rt: GunRuntimeState, pressed: boolean, held: boolean): boolean {
  // No zoom and no reload here; the magazine is left as it was.
  rt.scopeZoom = 0;
  rt.adsActive = false;
  rt.reloadTicks = 0;
  if (rt.dual) rt.dual.reloadTicks = 0;
  const c = p.combat;
  const v = p.vitals;
  if (!c || !v || !(pressed || held)) return false;
  // Free hands only: a swing, a roll or the last cast plays out first.
  if (c.action && c.action.kind !== 'block') return false;
  const id = pachaGunSpell(itemId);
  if ((c.cooldowns[id] ?? 0) > 0) {
    if (pressed) ctx.events.push({ type: 'cooldown', entity: p.id, spell: id });
    return false;
  }
  const woven = ctx.now - c.lastHitTick <= WOVEN.window;
  const cost = spellCost(p, id, woven);
  if (v.mana < cost) {
    if (pressed) ctx.events.push({ type: 'noMana', entity: p.id, spell: id });
    return false;
  }
  v.mana -= cost;
  const def = SPELLS[id];
  const release = woven ? def.wovenRelease : def.release;
  c.action = { kind: 'cast', spell: id, t: 0, release, woven, released: false };
  ctx.events.push({ type: 'castStart', entity: p.id, spell: id, release, woven });
  return true;
}
