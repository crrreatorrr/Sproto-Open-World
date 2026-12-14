/**
 * The combat plugin (WP3, docs/audio/SOUND_ARCHITECTURE.md §3.14, §3.7): every combat-owned SimEvent
 * has its cue, nothing else does, a hit sounds once, enemies and bosses are placed where they are,
 * presentHit's `hit()` is always accepted, and enemy voices stay within their caps. The engine and
 * mixer are the music tests' fakes over the real generated sound table.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEON_OWNER, EVENT_OWNER, type AudioFrame, type AudioRuntime, type HitEvent, type MusicState } from '../../src/audio/api';
import { createCombat } from '../../src/audio/cues';
import { MAX_ENEMY_VOCALS } from '../../src/audio/cues/enemies';
import type { Entity, EntityId } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import { Clock, FakeEngine, FakeMixer, World, type FakeEntity } from './musicFakes';

const ME = 1 as EntityId;
const GRUNT = 2 as EntityId;
const BOSS = 3 as EntityId;
const SHOT = 4 as EntityId;
const DUMMY = 5 as EntityId;
const at = (x: number, z: number) => ({ x, y: 0, z });

function enemy(id: number, def: string, x: number, extra: Partial<Entity> = {}): FakeEntity {
  return {
    id: id as EntityId,
    tf: { pos: at(x, 100) } as Entity['tf'],
    vitals: { hp: 100, hpMax: 100 } as Entity['vitals'],
    body: { height: 1.6 } as Entity['body'],
    brain: { def, state: 'engage', target: ME } as unknown as Entity['brain'],
    view: { model: def } as Entity['view'],
    ...extra,
  };
}

function setup(o: { locked?: boolean; music?: MusicState['state'] } = {}) {
  const clock = new Clock();
  const mixer = new FakeMixer(clock);
  mixer.locked = !!o.locked;
  const engine = new FakeEngine(clock, mixer);
  const world = new World();
  world.add(enemy(GRUNT, 'grunt', 104));
  world.add(enemy(BOSS, 'scrapjaw', 110, { boss: { state: 'fight', phase: 1 } as unknown as Entity['boss'] }));
  world.add({ id: SHOT, tf: { pos: at(102, 100) } as Entity['tf'], projectile: { kind: 'coin', owner: GRUNT } as unknown as Entity['projectile'] });
  world.add(enemy(DUMMY, 'dummy_passive', 101));
  const frame = (): AudioFrame => ({
    view: world.view(), me: ME, player: world.player as Entity, playerView: null, dt: 1 / 60, app: 'playing' as AudioFrame['app'],
    mode: 'world' as AudioFrame['mode'], camera: { pos: at(100, 100), fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } },
    cells: null, region: null,
  });
  const music: MusicState = { state: o.music ?? 'combat', bossFamily: null, lowHealth: false, stinger: null };
  const rt: AudioRuntime = {
    engine, mixer, music, log: () => {},
    get frame() {
      return frame();
    },
  };
  const combat = createCombat(rt);
  return { clock, engine, mixer, world, frame, combat };
}

const P = at(103, 100);
/** One or more events of every SimEvent type the combat plugin owns. */
const SAMPLES: Partial<Record<SimEvent['type'], SimEvent[]>> = {
  swing: [{ type: 'swing', entity: ME, move: 'light1', heavy: false }, { type: 'swing', entity: GRUNT, move: 'slash', heavy: false }],
  hit: [{ type: 'hit', attacker: ME, target: GRUNT, move: 'light1', damage: 5, kind: 'physical', affinity: 'normal', crit: false, heavy: false, pos: P, hitstop: 0 } as unknown as SimEvent],
  block: [{ type: 'block', attacker: GRUNT, target: ME, damage: 0, guardBreak: false, pos: P }],
  parry: [{ type: 'parry', attacker: GRUNT, target: ME, projectile: false, pos: P }],
  dodgePerfect: [{ type: 'dodgePerfect', entity: ME, attacker: GRUNT }],
  dodge: [{ type: 'dodge', entity: ME }],
  outOfReach: [{ type: 'outOfReach', attacker: ME, target: GRUNT, pos: P }],
  noStamina: [{ type: 'noStamina', entity: ME }],
  stagger: [{ type: 'stagger', entity: ME, ticks: 20 }, { type: 'stagger', entity: GRUNT, ticks: 20 }],
  telegraph: [{ type: 'telegraph', entity: GRUNT, move: 'slash', ticks: 20, unblockable: true }],
  fire: [{ type: 'fire', entity: GRUNT, projectile: SHOT }],
  death: [{ type: 'death', entity: GRUNT, killer: ME }, { type: 'death', entity: ME, killer: GRUNT }],
  castStart: [{ type: 'castStart', entity: ME, spell: 'bolt', release: 10, woven: false }],
  cast: [{ type: 'cast', entity: ME, spell: 'bolt', woven: false }],
  noMana: [{ type: 'noMana', entity: ME, spell: 'bolt' }],
  cooldown: [{ type: 'cooldown', entity: ME, spell: 'bolt' }],
  explode: [{ type: 'explode', entity: ME, spell: 'blast', pos: P, radius: 3 }],
  nova: [{ type: 'nova', entity: ME, pos: P, radius: 3 }],
  zap: [{ type: 'zap', entity: ME, points: [P, P], targets: [GRUNT] }],
  power: [{ type: 'power', fx: 'ward', entity: ME, pos: P }],
  status: [{ type: 'status', entity: GRUNT, status: 'burn', stacks: 1, affinity: 'normal' } as unknown as SimEvent],
  statusEnd: [{ type: 'statusEnd', entity: ME, status: 'burn' }],
  cleanse: [{ type: 'cleanse', entity: ME } as unknown as SimEvent],
  frozen: [{ type: 'frozen', entity: GRUNT, ticks: 30 }],
  interrupt: [{ type: 'interrupt', entity: ME, by: GRUNT }],
  blink: [{ type: 'blink', entity: ME, from: P, to: P }],
  spellFx: [{ type: 'spellFx', fx: 'starfall', entity: ME, pos: P }],
  boltCharge: [{ type: 'boltCharge', entity: ME, frac: 0.5 }],
  plunge: [{ type: 'plunge', entity: ME, pos: P, radius: 3, hits: 1 }],
  bossSummon: [{ type: 'bossSummon', boss: BOSS, count: 2 }],
  bossImpact: [{ type: 'bossImpact', boss: BOSS, pos: P, pillar: true }],
  rockLand: [{ type: 'rockLand', pos: P, radius: 2 }],
  lock: [{ type: 'lock', entity: ME, target: GRUNT }],
  cue: [{ type: 'cue', cue: 'horn', pos: P }, { type: 'cue', cue: 'whine', entity: GRUNT, frac: 0.5 }],
  totemPlaced: [{ type: 'totemPlaced', entity: ME, item: 'totem', pos: P }],
  drink: [{ type: 'drink', entity: ME, charges: 2 }],
  bark: [{ type: 'bark', entity: GRUNT, speaker: 'x', text: 'y' }],
  spawn: [{ type: 'spawn', entity: GRUNT }],
};
/** Combat moments with no sound of their own: a hit's is presentHit's `hit()`; the rest are words on screen. */
const SILENT = new Set<SimEvent['type']>(['hit', 'outOfReach', 'bark']);
const combatTypes = (Object.keys(EVENT_OWNER) as SimEvent['type'][]).filter((t) => EVENT_OWNER[t] === 'combat');

describe('combat cues', () => {
  it('has a sample of every combat-owned event', () => {
    expect(combatTypes.filter((t) => !SAMPLES[t])).toEqual([]);
  });

  it('plays a known cue for every combat event, and nothing for silent ones', () => {
    for (const t of combatTypes) {
      for (const e of SAMPLES[t]!) {
        const { engine, combat, frame } = setup();
        combat.event!(e, frame());
        if (SILENT.has(t)) expect(engine.plays.map((p) => p.id), t).toEqual([]);
        else expect(engine.plays.length, `${t} ${JSON.stringify(e)}`).toBeGreaterThan(0);
        for (const p of engine.plays) expect(engine.def(p.id), `${t}: ${p.id}`).toBeDefined();
      }
    }
  });

  it('plays nothing for events other plugins own', () => {
    const { engine, combat, frame } = setup();
    const others: SimEvent[] = [
      { type: 'jump', entity: ME }, { type: 'bossIntro', boss: BOSS } as unknown as SimEvent, { type: 'pickup', entity: ME, kind: 'heart', amount: 1 },
      { type: 'levelUp', entity: ME, level: 2, points: 1 }, { type: 'wave', wave: 1, loop: 0, enemies: 3 },
    ];
    for (const e of others) combat.event!(e, frame());
    expect(engine.plays).toEqual([]);
  });

  it('owns the dungeon hazard, rate-limited', () => {
    expect(DUNGEON_OWNER.hazardDamage).toBe('combat');
    const { engine, combat, frame, world } = setup();
    const e = { type: 'hazardDamage' } as Parameters<NonNullable<typeof combat.dungeon>>[0];
    combat.dungeon!(e, frame());
    combat.dungeon!(e, frame());
    world.now += 40;
    combat.dungeon!(e, frame());
    expect(engine.played('sfx_player_hit_thud')).toHaveLength(2);
  });

  it('sounds a hit once: the event is silent and hit() plays one impact', () => {
    const { engine, combat, frame } = setup();
    const hit = SAMPLES.hit![0] as HitEvent;
    combat.event!(hit, frame());
    expect(engine.plays).toEqual([]);
    expect(combat.hit(hit, frame())).toBe(true);
    const impacts = engine.plays.filter((p) => /^sfx_(staff_hit|bullet_hit|spell_.*_impact|dummy_hit)/.test(p.id));
    expect(impacts.map((p) => p.id)).toEqual(['sfx_staff_hit_light']);
  });

  it('picks the staff impact by weight', () => {
    const { engine, combat, frame } = setup();
    const base = SAMPLES.hit![0] as HitEvent;
    combat.hit({ ...base, heavy: true }, frame());
    combat.hit({ ...base, crit: true }, frame());
    combat.hit({ ...base, strike: 'backstab' } as HitEvent, frame());
    combat.hit({ ...base, strike: 'breakCrit' } as HitEvent, frame());
    combat.hit({ ...base, target: DUMMY }, frame());
    const ids = engine.plays.map((p) => p.id).filter((id) => /^sfx_(staff_hit|dummy_hit)/.test(id));
    expect(ids).toEqual(['sfx_staff_hit_heavy', 'sfx_staff_hit_crit', 'sfx_staff_hit_backstab', 'sfx_staff_hit_breakcrit', 'sfx_dummy_hit']);
  });

  it('places enemy and boss sounds, and keeps the player 2D', () => {
    const { engine, combat, frame } = setup();
    combat.event!({ type: 'swing', entity: ME, move: 'light1', heavy: false }, frame());
    combat.event!({ type: 'swing', entity: GRUNT, move: 'slash', heavy: false }, frame());
    combat.event!({ type: 'swing', entity: BOSS, move: 'bite', heavy: false }, frame());
    const [mine, grunt, boss] = engine.plays;
    expect(mine.id).toBe('sfx_staff_swing_light');
    expect(mine.o.pos).toBeUndefined();
    expect(grunt.o.pos).toMatchObject({ x: 104, z: 100 });
    expect(engine.def(grunt.id)?.spatial).toBeDefined();
    expect(boss.id).toBe('sfx_boss_scrapjaw_bite');
    expect(boss.o.pos).toMatchObject({ x: 110, z: 100 });
    expect(engine.def(boss.id)?.spatial?.model).toBe('hrtf');
  });

  it('accepts a hit on the player and on a boss even while audio is locked', () => {
    const { combat, frame } = setup({ locked: true });
    const base = SAMPLES.hit![0] as HitEvent;
    expect(combat.hit({ ...base, attacker: GRUNT, target: ME }, frame())).toBe(true);
    expect(combat.hit({ ...base, target: BOSS }, frame())).toBe(true);
    expect(combat.hit({ ...base, move: 'gun_shot', target: GRUNT }, frame())).toBe(true);
  });

  it('caps enemy voices: one pain per enemy per 0.6 s, at most six at once', () => {
    const { engine, combat, frame, world } = setup();
    const base = SAMPLES.hit![0] as HitEvent;
    const pains = () => engine.plays.filter((p) => /^sfx_en_.*_pain$/.test(p.id));
    combat.hit(base, frame());
    combat.hit(base, frame());
    expect(pains()).toHaveLength(1);
    for (let i = 0; i < 10; i++) world.add(enemy(100 + i, 'grunt', 104 + i));
    world.now += 40;
    for (let i = 0; i < 10; i++) combat.hit({ ...base, target: (100 + i) as EntityId }, frame());
    // The first enemy's pain is still sounding: five more fill the cap.
    expect(pains()).toHaveLength(MAX_ENEMY_VOCALS);
  });

  it('leaves a planned boss death to the music', () => {
    const { engine, combat, frame } = setup({ music: 'boss_p2' });
    combat.event!({ type: 'death', entity: BOSS, killer: ME }, frame());
    expect(engine.plays).toEqual([]);
  });

  it('lands one final blow on a felled boss, and leaves an elite death to the victory sequence', () => {
    const { engine, combat, frame, world } = setup({ music: 'victory' });
    const boss = world.entities.find((e) => e.id === BOSS)!;
    const base = { ...(SAMPLES.hit![0] as HitEvent), target: BOSS };
    combat.hit(base, frame());
    expect(engine.played('sfx_boss_final_blow')).toHaveLength(0);
    boss.vitals = { hp: 0, hpMax: 100 } as Entity['vitals'];
    combat.hit(base, frame());
    combat.hit(base, frame());
    expect(engine.played('sfx_boss_final_blow')).toHaveLength(1);
    world.add(enemy(9, 'thrice_burnt', 106));
    const before = engine.plays.length;
    combat.event!({ type: 'death', entity: 9 as EntityId, killer: ME }, frame());
    expect(engine.plays.length).toBe(before);
  });

  it('cuts a wind-up at the release', () => {
    const { engine, combat, frame } = setup();
    combat.event!(SAMPLES.castStart![0], frame());
    const windup = engine.plays[0];
    expect(windup.id).toBe('sfx_spell_arcane_windup');
    combat.event!(SAMPLES.cast![0], frame());
    expect(windup.h.stopped).not.toBeNull();
  });

  it('stops its loops at the end', () => {
    const { engine, combat, frame } = setup();
    combat.event!({ type: 'power', fx: 'emberStart', entity: ME, pos: P }, frame());
    const breath = engine.last('sfx_spell_fire_breath')!;
    expect(breath.h.alive).toBe(true);
    combat.end!();
    expect(breath.h.alive).toBe(false);
  });
});
