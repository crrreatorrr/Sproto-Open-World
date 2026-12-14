/**
 * Spells, statuses and the C3 powers (docs/audio/SOUND_ARCHITECTURE.md §3.14): a wind-up by element
 * cut at the release, the release, the spell's moment (explosion, nova, zap, ward, wall…), statuses,
 * and the Pacha spells' `sfx_spell_<fx>` (their expansion placeholder is the fallback). The local
 * player's casting is 2D; what lands out in the world is placed there.
 */
import type { EntityId } from '../../sim/entity';
import type { PowerFxId, SimEvent } from '../../sim/events';
import type { AudioFrame, VoiceHandle } from '../api';
import { legacyOf } from '../legacy';
import { chest, spellElement, type CueKit, type ImpactElement, type LegacyCue } from './combat';

type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;

/** The cast sound each element made before the overhaul (only Bolt, Blast and Static Snare had one). */
const OLD_CAST: Readonly<Record<string, LegacyCue>> = {
  bolt: { id: 'boltCast' }, blast: { id: 'boltCast', rate: 0.62, gain: 1.2 }, staticSnare: { id: 'boltCast', rate: 1.45, gain: 0.9 },
};
/** A status's sound at most once per this many ticks per entity and status. */
const STATUS_GAP = 10;
/** Ember Breath's flame stops this many ticks after its last pulse. */
const BREATH_TAIL = 30;

/** The C3 powers: their sound, and whether it is the caster's own (2D for me) or out where it lands. */
const POWER: Readonly<Partial<Record<PowerFxId, { id: string; self?: boolean }>>> = {
  ward: { id: 'sfx_spell_ward_up', self: true },
  wardReflect: { id: 'sfx_spell_ward_reflect', self: true },
  wardBlock: { id: 'sfx_spell_ward_block', self: true },
  snareRoot: { id: 'sfx_spell_snare_root' },
  swarm: { id: 'sfx_spell_swarm_launch', self: true },
  wall: { id: 'sfx_spell_bramble_wall' },
  wallStun: { id: 'sfx_spell_bramble_stun' },
  wallEnd: { id: 'sfx_spell_bramble_end' },
  vine: { id: 'sfx_spell_vine_pull' },
  bloom: { id: 'sfx_spell_heal_bloom' },
  emberPulse: { id: 'sfx_spell_ember_pulse', self: true },
  surge: { id: 'sfx_spell_surge' },
};

export interface SpellCues {
  castStart(e: Ev<'castStart'>, f: AudioFrame): void;
  cast(e: Ev<'cast'>, f: AudioFrame): void;
  boltCharge(e: Ev<'boltCharge'>, f: AudioFrame): void;
  noMana(e: Ev<'noMana'>, f: AudioFrame): void;
  cooldown(e: Ev<'cooldown'>, f: AudioFrame): void;
  explode(e: Ev<'explode'>, f: AudioFrame): void;
  nova(e: Ev<'nova'>, f: AudioFrame): void;
  zap(e: Ev<'zap'>, f: AudioFrame): void;
  status(e: Ev<'status'>, f: AudioFrame): void;
  statusEnd(e: Ev<'statusEnd'>, f: AudioFrame): void;
  cleanse(e: Ev<'cleanse'>, f: AudioFrame): void;
  frozen(e: Ev<'frozen'>, f: AudioFrame): void;
  interrupt(e: Ev<'interrupt'>, f: AudioFrame): void;
  blink(e: Ev<'blink'>, f: AudioFrame): void;
  spellFx(e: Ev<'spellFx'>, f: AudioFrame): void;
  power(e: Ev<'power'>, f: AudioFrame): void;
  sizzle(pos: { x: number; y: number; z: number } | null): void;
  frame(f: AudioFrame): void;
  end(): void;
}

export function createSpellCues(kit: CueKit): SpellCues {
  const { rt } = kit;
  const windups = new Map<EntityId, VoiceHandle>();
  let charge: VoiceHandle | null = null;
  let breath: { h: VoiceHandle | null; entity: EntityId; last: number } | null = null;
  /** Frozen bodies and the tick their ice breaks (the sim says nothing when it does). */
  const thaw = new Map<EntityId, number>();

  const cut = (entity: EntityId, fade = 0.06) => {
    windups.get(entity)?.stop(fade);
    windups.delete(entity);
  };
  const el = (spell: string): ImpactElement => spellElement(spell);

  return {
    castStart(e, f) {
      cut(e.entity);
      const id = e.woven ? 'sfx_spell_woven' : `sfx_spell_${el(e.spell)}_windup`;
      // A woven cast has its own bright chime at the hands; anyone else's wind-up is placed at them.
      const h = kit.on(id, e.entity, f);
      if (h) windups.set(e.entity, h);
    },
    cast(e, f) {
      cut(e.entity);
      if (e.entity === f.me) {
        charge?.stop(0.05);
        charge = null;
      }
      const old = OLD_CAST[e.spell];
      const legacy = old && e.spell === 'bolt' && e.woven ? { ...old, rate: 1.15 } : old ?? null;
      kit.cueOr(`sfx_spell_${el(e.spell)}_release`, legacy, e.entity === f.me ? null : chest(f, e.entity));
    },
    boltCharge(e, f) {
      if (e.entity !== f.me) return;
      // One loop that climbs with the charge; before its file exists, a chime per pulse that climbs.
      if (charge?.alive) charge.setRate(1 + e.frac * 0.9, 0.05);
      else charge = kit.play('sfx_spell_charge_loop', { rate: 1 + e.frac * 0.9 });
    },
    noMana(e, f) {
      if (e.entity === f.me) kit.play('sfx_spell_fizzle');
    },
    cooldown(e, f) {
      if (e.entity === f.me) kit.play('ui_cooldown');
    },
    explode(e) {
      kit.at(e.spell ? 'sfx_spell_fire_explode' : 'sfx_explosion_rocket', e.pos);
    },
    nova(e) {
      kit.at('sfx_spell_ice_nova', e.pos);
    },
    zap(e, f) {
      kit.at('sfx_spell_lightning_chain', e.points[1] ?? e.points[0] ?? chest(f, e.entity));
    },
    status(e, f) {
      if (!kit.gate(`status:${e.entity}:${e.status}`, STATUS_GAP, f.view.now)) return;
      const id = e.status === 'burn' ? 'sfx_status_burn' : e.status === 'chill' ? 'sfx_status_chill' : 'sfx_status_shock';
      kit.on(id, e.entity, f);
    },
    statusEnd(e, f) {
      if (e.entity === f.me) kit.play('sfx_status_end');
    },
    cleanse(e, f) {
      if (e.entity === f.me) kit.play('sfx_cleanse');
    },
    frozen(e, f) {
      kit.on('sfx_spell_ice_freeze', e.entity, f);
      thaw.set(e.entity, f.view.now + e.ticks);
    },
    interrupt(e, f) {
      cut(e.entity, 0.02);
      kit.on('sfx_spell_interrupt', e.entity, f);
    },
    blink(e, f) {
      // Moonstep's sound (the Pacha spell is a blink too); before its file, Blink's old chime.
      kit.cueOr('sfx_spell_moonstep', { id: 'shieldUp', rate: 1.6, gain: 0.6 }, e.entity === f.me ? null : e.to);
    },
    spellFx(e, f) {
      const id = `sfx_spell_${e.fx}`;
      const pos = e.entity === f.me ? null : e.pos;
      if (rt.engine.def(id)) kit.at(id, pos);
      // An fx the manifest doesn't know yet: the expansion's own placeholder (render's deferred chunk).
      else legacyOf(rt)?.expansionSound?.(id);
    },
    power(e, f) {
      const mine = e.entity === f.me;
      if (e.fx === 'surgeReady') {
        if (mine) kit.play('sfx_spell_surge_ready');
        return;
      }
      if (e.fx === 'emberStart') {
        breath?.h?.stop(0.1);
        breath = { h: mine ? kit.play('sfx_spell_fire_breath') : kit.follow('sfx_spell_fire_breath', e.entity), entity: e.entity, last: f.view.now };
        return;
      }
      if (e.fx === 'emberPulse' && breath?.entity === e.entity) {
        breath.last = f.view.now;
        // The loop carries the flame once it has a file: the per-pulse whoosh is the stand-in.
        if (breath.h?.alive) return;
      }
      const p = POWER[e.fx];
      if (!p) return;
      kit.at(p.id, mine && p.self ? null : e.pos);
    },
    sizzle(pos) {
      kit.at('sfx_status_burn', pos, { rate: 1.3, gain: 0.4 });
    },
    frame(f) {
      if (thaw.size > 0) for (const [id, t] of thaw) {
        if (f.view.now < t) continue;
        thaw.delete(id);
        const who = f.view.get(id);
        if (who && (who.vitals?.hp ?? 1) > 0) kit.on('sfx_spell_ice_shatter', id, f);
      }
      if (breath && f.view.now - breath.last > BREATH_TAIL) {
        breath.h?.stop(0.25);
        breath = null;
      }
    },
    end() {
      for (const h of windups.values()) h.stop(0.05);
      windups.clear();
      thaw.clear();
      charge?.stop(0.05);
      charge = null;
      breath?.h?.stop(0.05);
      breath = null;
    },
  };
}
