import { GUN_KEYS, GUN_PAD, KEYS, PAD } from '../input/bindings';
import type { PadStyle } from '../input/Gamepad';
import { promptLabel } from '../input/glyphs';
import type { Combat } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import { MOMENT_SEC, type Toast } from './notices';

/**
 * First-time hints (plan §6.4, M4): each shows once per session, the first time its moment happens
 * in play, so the game teaches a rule right when it matters. Button names follow the device in use.
 */
export type TipId = 'lockOn' | 'unblockable' | 'resisted' | 'weak' | 'noMana' | 'blocked' | 'parried' | 'newSpell';

/** What the player holds: `touch` is the buttons on the screen, which tips call by their labels (ui/touch/touchLayout.ts). */
export type TipDevice = 'pad' | 'kbm' | 'touch';

/**
 * The buttons a tip names, read from the live bindings (a rebind shows in the next tip). `gun`: a gun
 * is in hand, so the spells sit on the gun layout's keys and one button swings (QA PLAY-03).
 */
function buttons(device: Exclude<TipDevice, 'touch'>, style: PadStyle, gun: boolean) {
  const dev = device === 'pad' ? 'gamepad' : 'kbm';
  const label = (a: keyof typeof KEYS & keyof typeof PAD) => promptLabel(dev, style, KEYS[a], PAD[a]);
  const keys = gun ? GUN_KEYS : KEYS;
  const cast = device === 'pad'
    ? `${promptLabel(dev, style, [], (gun ? GUN_PAD : PAD).spellModifier)} + a face button`
    : [keys.spell1, keys.spell2, keys.spell3, keys.spell4].map((k) => promptLabel(dev, style, k, [])).join(' ');
  const melee = promptLabel(dev, style, GUN_KEYS.melee, GUN_PAD.melee);
  return { lock: label('lock'), dodge: label('dodge'), heavy: label('heavy'), block: label('block'), melee, cast };
}

/** Which tip this event earns, if any. `me` is the local player's entity id. */
export function tipFor(e: SimEvent, me: number | null): TipId | null {
  switch (e.type) {
    case 'telegraph':
      return e.unblockable ? 'unblockable' : 'lockOn';
    case 'hit':
      if (e.attacker !== me) return null;
      return e.affinity === 'resist' ? 'resisted' : e.affinity === 'weak' ? 'weak' : null;
    case 'noMana':
      return e.entity === me ? 'noMana' : null;
    case 'block':
      return e.target === me ? 'blocked' : null;
    case 'parry':
      // Only a parry that stunned someone has a riposte to teach.
      return e.target === me && e.stun ? 'parried' : null;
    case 'spellLearned':
      return e.entity === me ? 'newSpell' : null;
    default:
      return null;
  }
}

/** The tips that name a button, for a thumb. The rest read the same on every device. */
function touchTip(id: TipId, gun: boolean): string | null {
  switch (id) {
    case 'lockOn':
      return 'Enemy! Tap Lock to lock on.';
    case 'unblockable':
      return "That attack can't be blocked. Tap Dodge!";
    case 'noMana':
      return gun ? 'Out of mana. Melee hits refill it.' : null;
    case 'blocked':
      return 'Blocked! Tap Block just before a blow lands to parry it. Tap Heavy right after a block to counter.';
    case 'parried':
      return "Parried! It's stunned: tap Heavy now to riposte for huge damage.";
    case 'newSpell':
      return `New spell! Tap its icon beside ${gun ? 'Fire' : 'Attack'} to cast it.`;
    default:
      return null;
  }
}

export function tipText(id: TipId, device: TipDevice, style: PadStyle = 'xbox', gun = false): string {
  const touch = device === 'touch' ? touchTip(id, gun) : null;
  if (touch) return touch;
  const b = buttons(device === 'pad' ? 'pad' : 'kbm', style, gun);
  switch (id) {
    case 'lockOn':
      return `Enemy! Press ${b.lock} to lock on.`;
    case 'unblockable':
      return `That attack can't be blocked. Dodge it with ${b.dodge}!`;
    case 'resisted':
      return 'Resisted! Try another kind of damage.';
    case 'weak':
      return 'Weak spot! That damage hits harder here.';
    case 'noMana':
      return gun ? `Out of mana. Melee hits (${b.melee}) refill it.` : 'Out of mana. Staff hits refill it.';
    case 'blocked':
      return `Blocked! Tap ${b.block} just before a blow lands to parry it. ${b.heavy} right after a block counters.`;
    case 'parried':
      return `Parried! It's stunned: press ${b.heavy} now to riposte for huge damage.`;
    case 'newSpell':
      return `New spell! Cast with ${b.cast}.`;
  }
}

/**
 * The counter-attack a heavy press would be right now, and the ticks left to press it. Hidden while
 * the player can't act on it (a riposte can cancel an attack's recovery; a guard counter can't).
 */
export function counterPrompt(c: Readonly<Pick<Combat, 'action' | 'riposteUntil' | 'guardCounterUntil'>>, now: number): { text: string; ticks: number } | null {
  const kind = c.action?.kind;
  const guarding = !kind || kind === 'block';
  if (now < c.riposteUntil && (guarding || kind === 'attack')) return { text: 'Riposte!', ticks: c.riposteUntil - now };
  if (now < c.guardCounterUntil && guarding) return { text: 'Counter!', ticks: c.guardCounterUntil - now };
  return null;
}

/** Remembers which tips have shown this session. */
export class Tutorial {
  private readonly seen = new Set<TipId>();

  /** The text to show for this event, once per tip; null otherwise. `gun`: a gun is in hand. */
  tip(e: SimEvent, me: number | null, device: TipDevice, style: PadStyle = 'xbox', gun = false): string | null {
    return this.toast(e, me, device, style, gun)?.text ?? null;
  }

  /**
   * The same as a toast (Notices): a warning about a blow on its way shows at once, a hint about the
   * fight is dropped if it can't show while it still helps, and a new spell's keys wait their turn.
   */
  toast(e: SimEvent, me: number | null, device: TipDevice, style: PadStyle = 'xbox', gun = false): Toast | null {
    const id = tipFor(e, me);
    if (!id || this.seen.has(id)) return null;
    // Nothing to teach about blocking with a gun in hand: it can't. The tip keeps for a staff.
    if (gun && (id === 'blocked' || id === 'parried')) return null;
    this.seen.add(id);
    const text = tipText(id, device, style, gun);
    if (id === 'unblockable' || id === 'noMana' || id === 'parried') return { text, now: true };
    return id === 'newSpell' ? { text } : { text, fresh: MOMENT_SEC };
  }
}
