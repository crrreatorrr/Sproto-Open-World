/**
 * The combat plugin (docs/audio/SOUND_ARCHITECTURE.md §3.14, §3.7, WP3): the one owner of every
 * combat SimEvent's sound (EVENT_OWNER 'combat'), presentHit's sound (`hit`), the gun ticks (`gun`),
 * the Drake's far cry, and the dungeon's hazard. App.present* keep their visuals and play nothing.
 *
 * - player.ts: the player's swings, guard, dodges, hurt, death, tonic, lock-on, movement tech.
 * - enemies.ts / enemyVoices.ts: enemy swings, tells, shots, deaths, and voices by family.
 * - bosses.ts: each boss's roars, signature attacks, pain and loops.
 * - spells.ts: wind-ups, releases, the spells' moments, statuses, powers, Pacha spells.
 * - guns.ts: shots, reloads, dry fire and bullet impacts (recorded or synth).
 */
import type { SimEvent } from '../../sim/events';
import { EVENT_OWNER, type AudioFrame, type CombatPlugin, type PluginFactory } from '../api';
import { createBossCues } from './bosses';
import { chest, createKit, impactId, impactOptions, isGunHit, isSpell } from './combat';
import { createEnemyCues, moveOf } from './enemies';
import { createGuns } from './guns';
import { createPlayerCues } from './player';
import { createSpellCues } from './spells';

/** The legacy sounds the combat stand-ins lean on most, fetched when play starts. */
const PRELOAD = ['clash', 'hurt', 'pillarHit', 'boltHit', 'rugWhoosh', 'carpetWhoosh', 'shieldBlock', 'shieldPerfect', 'stunHit', 'fireBurn', 'pillarCrumble', 'defeat', 'lifePackPickup'];
/** The generated files the player hears first. */
const PRELOAD_NEW = [
  'sfx_staff_hit_heavy', 'sfx_staff_hit_hard', 'sfx_staff_hit_crit', 'sfx_guard_block', 'sfx_guard_parry', 'sfx_player_hurt',
  'sfx_player_hit_thud',
];

export const createCombat: PluginFactory<CombatPlugin> = (rt) => {
  const kit = createKit(rt);
  const player = createPlayerCues(kit);
  const enemies = createEnemyCues(kit);
  const bosses = createBossCues(kit);
  const spells = createSpellCues(kit);
  const guns = createGuns(kit);
  let warmed = false;

  /** Whether an event's subject is the local player (a body with no brain is a player). */
  const isEnemy = (f: AudioFrame, id: number) => !!f.view.get(id)?.brain;

  function event(e: SimEvent, f: AudioFrame): void {
    const me = f.me;
    switch (e.type) {
      case 'hit':
        // presentHit calls hit() on the same frame: that is this hit's one sound.
        return;
      case 'swing':
        if (!isEnemy(f, e.entity)) player.swing(e, f);
        else if (!bosses.swing(e, f)) enemies.swing(e, f);
        return;
      case 'block':
        player.block(e, f);
        return;
      case 'parry':
        player.parry(e, f);
        return;
      case 'dodgePerfect':
        player.dodgePerfect(e, f);
        return;
      case 'dodge':
        player.dodge(e, f);
        return;
      case 'noStamina':
        player.noStamina(e, f);
        return;
      case 'stagger':
        if (e.entity === me) player.stagger(e, f);
        else if (isEnemy(f, e.entity)) enemies.stagger(e, f);
        return;
      case 'telegraph':
        enemies.telegraph(e, f);
        bosses.telegraph(e, f);
        return;
      case 'fire': {
        // Spells sound on their cast; a player's gun on its gun tick. Enemy shots here.
        const pr = f.view.get(e.projectile)?.projectile;
        if (pr?.spell || !isEnemy(f, e.entity)) return;
        const who = f.view.get(e.entity);
        const move = pr?.sourceMove ?? (who?.combat?.action?.kind === 'attack' ? who.combat.action.move : undefined);
        if (!bosses.fire(e, f, move)) enemies.fire(e, f, move && moveOf(who, move) ? move : undefined);
        return;
      }
      case 'death':
        if (e.entity === me) player.death(e, f);
        else if (isEnemy(f, e.entity) && !bosses.death(e, f)) enemies.death(e, f);
        return;
      case 'spawn':
        enemies.spawn(e, f);
        return;
      case 'lock':
        player.lock(e, f);
        return;
      case 'drink':
        player.drink(e, f);
        return;
      case 'plunge':
        player.plunge(e, f);
        return;
      case 'totemPlaced':
        player.totemPlaced(e, f);
        return;
      case 'castStart':
        spells.castStart(e, f);
        return;
      case 'cast':
        spells.cast(e, f);
        return;
      case 'boltCharge':
        spells.boltCharge(e, f);
        return;
      case 'noMana':
        spells.noMana(e, f);
        return;
      case 'cooldown':
        spells.cooldown(e, f);
        return;
      case 'explode':
        spells.explode(e, f);
        return;
      case 'nova':
        spells.nova(e, f);
        return;
      case 'zap':
        spells.zap(e, f);
        return;
      case 'status':
        spells.status(e, f);
        return;
      case 'statusEnd':
        spells.statusEnd(e, f);
        return;
      case 'cleanse':
        spells.cleanse(e, f);
        return;
      case 'frozen':
        spells.frozen(e, f);
        return;
      case 'interrupt':
        spells.interrupt(e, f);
        return;
      case 'blink':
        spells.blink(e, f);
        return;
      case 'spellFx':
        spells.spellFx(e, f);
        return;
      case 'power':
        spells.power(e, f);
        return;
      case 'bossSummon':
        bosses.summon(e, f);
        return;
      case 'bossImpact':
        bosses.impact(e);
        return;
      case 'rockLand':
        bosses.rockLand(e);
        return;
      case 'cue':
        cue(e, f);
        return;
      // Deliberately silent: "Too far" is a word on screen; a bark is a toast.
      case 'outOfReach':
      case 'bark':
      default:
        return;
    }
  }

  /** The presentation beats (`cue`): every kind is combat's (§3.7); the shrine and village ones play WP4's ids (world.json). */
  function cue(e: Extract<SimEvent, { type: 'cue' }>, f: AudioFrame): void {
    const pos = e.pos ?? chest(f, e.entity);
    switch (e.cue) {
      case 'horn':
        kit.at('sfx_camp_horn', pos);
        return;
      case 'bell':
        kit.at('sfx_call_adds_bell', pos);
        return;
      case 'whine': {
        const frac = e.frac ?? 0;
        kit.at('sfx_whine_charge', pos, { rate: 0.55 + frac * 1.1, gain: 0.2 + frac * 0.35 });
        return;
      }
      case 'roar':
        bosses.roarCue(e, f);
        return;
      case 'distantRoar':
        bosses.distantRoar(e.pos ?? null);
        return;
      case 'coinRing':
        kit.at('sfx_coin_ring', pos);
        return;
      case 'crack':
        bosses.crack(pos);
        return;
      case 'sizzle':
        spells.sizzle(pos);
        return;
      case 'tremor':
        bosses.tremor(e.pos ?? null);
        return;
      case 'hum': {
        const frac = e.frac ?? 0.5;
        kit.cueOr('sfx_shrine_tone', { id: 'shieldUp', rate: 0.5 + frac, gain: 0.15 + frac * 0.35 }, pos);
        return;
      }
      case 'chord':
        if (kit.ready('sfx_shrine_chord')) kit.at('sfx_shrine_chord', pos);
        else {
          kit.at('shieldUp', pos, { rate: 0.7, gain: 0.45 });
          kit.at('shieldPerfect', pos, { rate: 1.2, gain: 0.35 });
        }
        return;
      case 'sealDrop':
        kit.cueOr('sfx_seal_drop', { id: 'ticketPickup', rate: 0.8, gain: 0.7 }, pos);
        return;
      case 'beanstalkReveal':
        kit.at('sfx_beanstalk_reveal', pos);
        return;
      case 'react':
        kit.at('sfx_npc_cheer', pos);
        return;
      default:
        return;
    }
  }

  return {
    frame(f) {
      if (!warmed) {
        warmed = true;
        void rt.engine.preload([...PRELOAD, ...PRELOAD_NEW]);
      }
      player.frame(f);
      enemies.frame(f, (e, ff) => bosses.engage(e, ff));
      bosses.frame(f);
      spells.frame(f);
    },
    event(e, f) {
      if (EVENT_OWNER[e.type] === 'combat') event(e, f);
    },
    dungeon(e, f) {
      if (e.type === 'hazardDamage') player.hazard(f);
    },
    hit(e, f) {
      const me = f.me;
      if (e.target === me && me !== null) {
        const h = player.hurt(e, f);
        return h !== null || kit.play('hurt') !== null;
      }
      const mine = e.attacker === me || f.view.get(e.attacker)?.projectile?.owner === me;
      const id = impactId(e, f);
      let ok: boolean;
      if (isGunHit(e.move)) ok = guns.bulletHit(id, e.pos, mine);
      // My staff lands in my hands (2D); a spell lands where it lands; anyone else's blow is out there.
      else ok = kit.at(id, mine && !isSpell(e.move) ? null : e.pos, impactOptions(e)) !== null;
      if (!bosses.pain(e, f)) enemies.pain(e, f);
      bosses.finalBlow(e, f);
      // Never a silent hit (the smoke test stamps a sound on every one).
      return ok || kit.play('clash') !== null;
    },
    gun(e, f) {
      guns.gun(e, f);
    },
    flyoverCry(pos) {
      bosses.flyoverCry(pos);
    },
    end() {
      warmed = false;
      kit.reset();
      player.end();
      enemies.end();
      bosses.end();
      spells.end();
    },
  };
};
