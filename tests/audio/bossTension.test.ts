import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import type { EntityId } from '../../src/sim/entity';
import { BOSS_AUDIO, hpPhase, isEliteBoss, planOf, RISER_SEC } from '../../src/audio/music/bossTension';
import { ELITE_ENGAGE_M, ELITE_INTRO_SEC, ELITE_LEAVE_M } from '../../src/audio/music/MusicDirector';
import { bossTracks } from '../../src/audio/music/tracks';
import { T } from '../../src/audio/music/transitions';
import { barPhase, bossEntity, Clock, FakeEngine, FakeMixer, harness, type FakeEntity, type Harness } from './musicFakes';

/**
 * Boss music (docs/audio/SOUND_ARCHITECTURE.md §3.8 rows 6–11 and 14, §3.9): explore → boss_intro →
 * boss_p1 → phase 2 (the riser ends on a bar) → boss_p2 → victory, with the final blow's near-silence
 * before the death; the fallbacks while the themes are not generated; the per-boss specials; elites by
 * health.
 */

const frame = 1 / 60 + 1e-9;
const BOSS = 50 as EntityId;

function explore(): Harness {
  const h = harness();
  h.dir.title();
  h.idle(0.5, 'title');
  h.run(4);
  return h;
}

/** Scrapjaw idle nearby, then its intro (the bossIntro event), then the fight. */
function scrapjawFight(h: Harness): FakeEntity {
  const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'idle'));
  h.run(frame);
  b.boss!.state = 'intro';
  h.event({ type: 'bossIntro', boss: BOSS });
  h.run(1);
  b.boss!.state = 'fight';
  h.run(frame);
  return b;
}

describe('every boss has a plan', () => {
  it('every BossDef boss in content, and every elite boss, has a BOSS_AUDIO row', () => {
    const bosses = Object.entries(ENEMIES).filter(([, d]) => d.boss).map(([id]) => id);
    expect(bosses.length).toBeGreaterThanOrEqual(10);
    for (const id of bosses) {
      expect(BOSS_AUDIO[id], id).toBeDefined();
      expect(isEliteBoss(id), id).toBe(false);
    }
    for (const [id, plan] of Object.entries(BOSS_AUDIO)) {
      const def = ENEMIES[id];
      expect(def, id).toBeDefined();
      // Elites have no BossDef and phase by health.
      if (plan.hpPhases) expect(!def.boss && def.elite, id).toBe(true);
      else expect(def.boss, id).toBeDefined();
      // Each special names a move the boss really has.
      for (const sp of plan.specials ?? []) {
        if ('move' in sp) expect(def.moves.map((m) => m.id), `${id} ${sp.move}`).toContain(sp.move);
      }
    }
  });

  it('every sound a plan names is in the music manifest, and every family has its themes', () => {
    const e = new FakeEngine(new Clock(), new FakeMixer(new Clock()));
    for (const [id, plan] of Object.entries(BOSS_AUDIO)) {
      for (const s of [plan.intro, plan.death, plan.epilogue]) if (s) expect(e.def(s), `${id} ${s}`).toBeDefined();
      for (const t of [...bossTracks(plan.family).base, ...bossTracks(plan.family).p2]) expect(e.def(t), t).toBeDefined();
    }
    for (const s of ['sfx_boss_intro_impact', 'sfx_boss_phase_riser', 'sfx_boss_phase_hit', 'sfx_tinnitus', 'stg_boss_intro', 'stg_victory']) {
      expect(e.def(s), s).toBeDefined();
    }
  });

  it('elites phase by health: 0.66 and 0.33', () => {
    const plan = planOf('unsung');
    expect(hpPhase(plan, 0.9)).toBe(1);
    expect(hpPhase(plan, 0.6)).toBe(2);
    expect(hpPhase(plan, 0.3)).toBe(3);
  });
});

describe('a boss fight with the themes not generated yet (the fallbacks)', () => {
  it('explore → boss_intro → boss_p1 → p2 by rate → victory → explore', () => {
    const h = explore();
    // Whatever the manifest holds today: this fight has no generated theme, riser, phase hit or intro
    // stinger, shared or the family's (the fake stinger never ends, so its dip would stay on).
    for (const id of ['mus_boss_beast', 'mus_boss_beast_p2', 'stg_boss_intro', 'stg_boss_intro_beast']) h.engine.fileMissing(id);
    h.engine.fileMissing('sfx_boss_phase_riser');
    h.engine.fileMissing('sfx_boss_phase_hit');
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'idle'));
    h.run(frame);
    // Near an idle boss: its family's scope loads ahead of the fight.
    expect(h.engine.loads).toContain('boss:beast');

    // Row 6: the intro.
    b.boss!.state = 'intro';
    h.event({ type: 'bossIntro', boss: BOSS });
    expect(h.state()).toBe('boss_intro');
    expect(h.dir.bossFamily).toBe('beast');
    expect(ex.gains.at(-1)).toMatchObject({ g: expect.closeTo(10 ** (-18 / 20), 6), ramp: T.introDipRamp });
    expect(h.mixer.holds.get('boss.ambience')).toEqual({ target: 'ambience', db: -7 });
    // Its cry: today's roar until sfx_boss_scrapjaw_intro is generated.
    expect(h.engine.played('bossRoar').length + h.engine.played('sfx_boss_scrapjaw_intro').length).toBe(1);
    h.run(1);
    expect(h.state()).toBe('boss_intro');

    // Row 7: the fight. The old track goes in 0.3 s; the legacy fight loop starts with the impact.
    b.boss!.state = 'fight';
    h.run(frame);
    expect(h.state()).toBe('boss_p1');
    expect(ex.stopped?.fade).toBe(T.oldOut);
    const theme = h.engine.last('musicBattle')!;
    expect(theme.o).toMatchObject({ loop: true, offset: 0 });
    expect(theme.o.at).toBeCloseTo(theme.t + T.themeLead, 9);
    expect(h.engine.last('sfx_boss_intro_impact')!.o.at).toBeCloseTo(theme.o.at!, 9);

    // Row 8: phase 2. The legacy rise plays at once (as it always did); the lift comes on the next
    // "bar", which on the gridless legacy loop is now + 0.1 s (§9's minimum lead).
    const t2 = h.clock.t;
    h.event({ type: 'bossPhase', boss: BOSS, phase: 2 });
    expect(h.engine.last('sfx_boss_phase_riser')!.t).toBeCloseTo(t2, 9);
    expect(h.state()).toBe('boss_p1');
    h.run(0.05);
    expect(theme.h.gains).toHaveLength(0);
    h.run(0.1);
    expect(theme.h.lastGain).toBeCloseTo(10 ** (1.5 / 20), 6);

    // Row 9: phase 3 with no _p2 file: the theme quickens 4% (the legacy behaviour).
    h.event({ type: 'bossPhase', boss: BOSS, phase: 3 });
    expect(h.state()).toBe('boss_p2');
    h.run(RISER_SEC + 0.2);
    expect(theme.h.rates.at(-1)!.r).toBeCloseTo(1.04, 9);
    expect(h.engine.played('musicBattle')).toHaveLength(1);

    // Row 10: the final blow.
    const tk = h.clock.t;
    h.event({ type: 'bossDefeated', boss: BOSS });
    b.boss!.state = 'dead';
    expect(h.state()).toBe('victory');
    // §9's near-silence: music and ambience −30 dB, every other sound but mine −12 dB; 10 / 220 / 300 ms.
    const blow = h.mixer.ducks.filter((d) => d.t === tk);
    expect(Object.fromEntries(blow.map((d) => [d.target, d.db]))).toEqual({
      music: -30, ambience: -30, 'sfx.enemy': -12, 'sfx.boss': -12, 'sfx.world': -12, voice: -12,
    });
    for (const d of blow) expect(d).toMatchObject({ hold: 0.22, attack: 0.01, release: 0.3 });
    expect(theme.h.stopped?.fade).toBe(T.themeOut);
    expect(h.engine.played('stg_victory')).toHaveLength(0);
    h.run(0.25);
    const sting = h.engine.last('stg_victory')!;
    expect(sting.t - tk).toBeGreaterThanOrEqual(0.22 - 1e-9);
    expect(sting.t - tk).toBeLessThan(0.22 + 2 / 60);
    expect(h.mixer.holds.has('boss.ambience')).toBe(false);
    expect(h.engine.released).toContainEqual({ scope: 'boss:beast', grace: 60 });

    // Row 11: the stinger ends; a second later explore comes back over 3 s from its kept bar.
    // Where explore was when the theme took over.
    const kept = (ex.offset + (ex.stopped!.t - ex.at) * ex.rate) % ex.loopLen;
    sting.h.end();
    h.run(0.9);
    expect(h.state()).toBe('victory');
    h.run(0.2);
    expect(h.state()).toBe('explore');
    const back = h.engine.last('mus_explore_sproutvale')!;
    expect(back.h).not.toBe(ex);
    expect(back.o.fadeIn).toBe(T.victoryIn);
    expect(back.o.offset).toBeCloseTo(Math.floor(kept / 2.4) * 2.4, 6);
    expect(h.dir.bossFamily).toBeNull();
    expect(h.transitions()).toEqual(expect.arrayContaining(['explore→boss_intro', 'boss_intro→boss_p1', 'boss_p1→boss_p2', 'boss_p2→victory', 'victory→explore']));
  });

  it('a fight seen without its bossIntro event (loaded mid-fight) still gets its music', () => {
    const h = explore();
    h.world.add(bossEntity(BOSS, 'skyfire_drake', 'fight'));
    h.run(frame);
    expect(h.state()).toBe('boss_intro');
    expect(h.dir.bossFamily).toBe('sky');
    h.run(frame);
    expect(h.state()).toBe('boss_p1');
  });
});

describe('a boss fight with its themes generated (no code change)', () => {
  it('the riser ends on a bar with the hit; phase 3 crossfades to _p2 on that bar, carrying the place', () => {
    const h = explore();
    for (const id of ['mus_boss_beast', 'mus_boss_beast_p2']) h.engine.fileArrives(id, { bpm: 120, beatsPerBar: 4, bars: 16 });
    for (const id of ['sfx_boss_phase_riser', 'sfx_boss_phase_hit', 'sfx_boss_intro_impact', 'sfx_boss_scrapjaw_death', 'stg_boss_intro', 'sfx_boss_scrapjaw_intro']) {
      h.engine.fileArrives(id);
    }
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'idle'));
    h.run(frame);
    b.boss!.state = 'intro';
    h.event({ type: 'bossIntro', boss: BOSS });
    // The beast family's own sting plays in place of the shared one.
    expect(h.engine.played('stg_boss_intro_beast')).toHaveLength(1);
    expect(h.engine.played('stg_boss_intro')).toHaveLength(0);
    expect(h.engine.played('sfx_boss_scrapjaw_intro')).toHaveLength(1);
    expect(h.engine.played('bossRoar')).toHaveLength(0);
    h.run(0.5);
    b.boss!.state = 'fight';
    h.run(frame);
    const theme = h.engine.last('mus_boss_beast')!;
    expect(h.engine.played('musicBattle')).toHaveLength(0);
    h.run(1.3);

    h.event({ type: 'bossPhase', boss: BOSS, phase: 2 });
    const riser = h.engine.last('sfx_boss_phase_riser')!;
    const hit = h.engine.last('sfx_boss_phase_hit')!;
    const bar = 2;
    expect(barPhase(theme.h, hit.o.at!, bar)).toBeLessThan(1e-6);
    expect(riser.o.at! + RISER_SEC).toBeCloseTo(hit.o.at!, 9);
    expect(riser.o.at!).toBeGreaterThanOrEqual(h.clock.t);

    h.run(5);
    h.event({ type: 'bossPhase', boss: BOSS, phase: 3 });
    const p2 = h.engine.last('mus_boss_beast_p2')!;
    expect(barPhase(theme.h, p2.o.at!, bar)).toBeLessThan(1e-6);
    // It starts where the base theme is on that bar (both loops are 32 s here).
    const at = p2.o.at!;
    expect(p2.o.offset).toBeCloseTo((theme.h.offset + (at - theme.h.at) * theme.h.rate) % 32, 6);
    expect(p2.o.offset).toBeGreaterThan(0);
    expect(h.engine.last('sfx_boss_phase_hit')!.o.at).toBeCloseTo(at, 9);
    h.run(at - h.clock.t + T.phaseXfade + 0.1);
    expect(theme.h.stopped?.fade).toBe(0.05);
    expect(theme.h.stopped!.t).toBeGreaterThanOrEqual(at + T.phaseXfade - 1e-9);

    const tk = h.clock.t;
    h.event({ type: 'bossDefeated', boss: BOSS });
    h.run(0.3);
    const death = h.engine.last('sfx_boss_scrapjaw_death')!;
    // The near-silence comes first, then the death.
    expect(h.mixer.ducks.at(-1)!.t).toBe(tk);
    expect(death.t - tk).toBeGreaterThanOrEqual(0.15);
    expect(death.t - tk).toBeLessThanOrEqual(0.3);
    expect(p2.h.stopped?.fade).toBe(T.themeOut);
  });
});

describe('row 14: the boss gets away', () => {
  it('no boss in intro or fight for 1 s: explore comes back, the scope is released', () => {
    const h = explore();
    for (const id of ['mus_boss_beast', 'stg_boss_intro', 'stg_boss_intro_beast']) h.engine.fileMissing(id);
    const b = scrapjawFight(h);
    const theme = h.engine.last('musicBattle')!.h;
    b.boss!.state = 'idle';
    h.run(0.9);
    expect(h.state()).toBe('boss_p1');
    h.run(0.2);
    expect(h.state()).toBe('explore');
    expect(h.transitions()).toContain('boss_p1→explore');
    // The legacy loop has no tempo: a 1.5 s equal-power crossfade, now (§9).
    const back = h.engine.last('mus_explore_sproutvale')!;
    expect(back.o.fadeIn).toBeUndefined();
    expect(back.o.gain).toBe(0);
    h.run(T.gridless + 0.1);
    expect(theme.stopped?.fade).toBe(0.05);
    expect(theme.lastGain).toBeCloseTo(0, 6);
    expect(back.h.lastGain).toBeCloseTo(1, 6);
    const tg = theme.gains.slice(-6);
    for (let i = 0; i < 6; i++) expect(tg[i].g ** 2 + back.h.gains[i].g ** 2, `step ${i}`).toBeCloseTo(1, 6);
    expect(h.mixer.holds.has('boss.ambience')).toBe(false);
    expect(h.dir.bossFamily).toBeNull();
  });

  it('my death in a fight: defeat, and the fight is over for the music', () => {
    const h = explore();
    scrapjawFight(h);
    h.event({ type: 'death', entity: 1 as EntityId, killer: BOSS });
    expect(h.state()).toBe('defeat');
    expect(h.engine.musicPlaying()).toHaveLength(0);
    expect(h.dir.bossFamily).toBeNull();
    expect(h.engine.released).toContainEqual({ scope: 'boss:beast', grace: 60 });
  });
});

describe('elite bosses (no BossDef): by presence and health', () => {
  function elite(h: Harness, def: string, dist: number): FakeEntity {
    const e = h.world.add(bossEntity(77, def, null));
    e.tf!.pos = { x: 100 + dist, y: 0, z: 100 };
    return e;
  }

  it('engages within 40 m on me, phases at 0.66 and 0.33, and its death is the victory', () => {
    const h = explore();
    for (const id of ['mus_unsung', 'mus_unsung_p2']) h.engine.fileMissing(id);
    const u = elite(h, 'unsung', ELITE_ENGAGE_M + 5);
    h.run(0.5);
    expect(h.state()).toBe('explore');
    expect(h.engine.loads).toContain('boss:unsung');
    u.tf!.pos.x = 100 + ELITE_ENGAGE_M - 1;
    h.run(frame);
    expect(h.state()).toBe('boss_intro');
    expect(h.dir.bossFamily).toBe('unsung');
    // The Unsung keeps the full −18 dB dip; its cry plays only once it is generated (no legacy roar).
    expect(h.engine.played('bossRoar')).toHaveLength(0);
    h.run(ELITE_INTRO_SEC + 0.1);
    expect(h.state()).toBe('boss_p1');
    expect(h.engine.played('musicBattle')).toHaveLength(1);
    // Between the engage and leave ranges it holds.
    u.tf!.pos.x = 100 + (ELITE_ENGAGE_M + ELITE_LEAVE_M) / 2;
    h.run(2);
    expect(h.state()).toBe('boss_p1');
    u.vitals!.hp = 600;
    h.run(frame);
    expect(h.engine.played('sfx_boss_phase_riser')).toHaveLength(1);
    expect(h.state()).toBe('boss_p1');
    u.vitals!.hp = 300;
    h.run(frame);
    expect(h.state()).toBe('boss_p2');
    h.event({ type: 'death', entity: 77 as EntityId, killer: 1 as EntityId });
    expect(h.state()).toBe('victory');
  });

  it('a Warden dips the music −12 dB; out of range for 1 s ends the fight', () => {
    const h = explore();
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    const w = elite(h, 'thrice_burnt', 10);
    h.run(frame);
    expect(h.state()).toBe('boss_intro');
    expect(h.dir.bossFamily).toBe('arcane');
    expect(ex.lastGain).toBeCloseTo(10 ** (-12 / 20), 6);
    h.run(ELITE_INTRO_SEC + 0.1);
    w.tf!.pos.x = 100 + ELITE_LEAVE_M + 5;
    h.run(1.1);
    expect(h.state()).toBe('explore');
  });

  it('not on me, or not engaged: no boss music', () => {
    const h = explore();
    const w = elite(h, 'stormherd', 10);
    w.brain!.target = 99 as EntityId;
    h.run(1);
    expect(h.state()).toBe('explore');
    w.brain!.target = 1 as EntityId;
    w.brain!.state = 'leash';
    h.run(1);
    expect(h.state()).toBe('explore');
  });
});

describe('specials (BossTension)', () => {
  it('Scrapjaw\'s slam closes the music in for its wind-up; rock landings duck it with a minimum gap', () => {
    const h = explore();
    scrapjawFight(h);
    h.event({ type: 'telegraph', entity: BOSS, move: 'slam', ticks: 40, unblockable: true });
    expect(h.mixer.lowpasses.get('tension')).toBe(1800);
    h.run(40 / 60 + 0.05);
    expect(h.mixer.lowpasses.has('tension')).toBe(false);
    const n = h.mixer.ducks.length;
    h.event({ type: 'rockLand', pos: { x: 0, y: 0, z: 0 }, radius: 2 });
    h.run(0.2);
    h.event({ type: 'rockLand', pos: { x: 0, y: 0, z: 0 }, radius: 2 });
    expect(h.mixer.ducks.length - n).toBe(1);
    h.run(0.4);
    h.event({ type: 'rockLand', pos: { x: 0, y: 0, z: 0 }, radius: 2 });
    expect(h.mixer.ducks.length - n).toBe(2);
    expect(h.mixer.ducks.at(-1)).toMatchObject({ target: 'music', db: -4 });
    // Another enemy's slam does nothing.
    h.event({ type: 'telegraph', entity: 3 as EntityId, move: 'slam', ticks: 40, unblockable: true });
    expect(h.mixer.lowpasses.has('tension')).toBe(false);
  });

  it('the Burrowmother underground is heard through earth', () => {
    const h = explore();
    const b = h.world.add(bossEntity(BOSS, 'burrowmother', 'fight'));
    h.run(2 * frame);
    expect(h.state()).toBe('boss_p1');
    b.boss!.under = true;
    h.run(frame);
    expect(h.mixer.lowpasses.get('tension.under')).toBe(900);
    b.boss!.under = false;
    h.run(frame);
    expect(h.mixer.lowpasses.has('tension.under')).toBe(false);
  });

  it('Glowie\'s flashbang on me rings: everything but me ducks, the music closes in', () => {
    const h = explore();
    h.world.add(bossEntity(BOSS, 'glowie', 'fight'));
    h.run(2 * frame);
    h.event({
      type: 'hit', attacker: BOSS, target: 1 as EntityId, move: 'flashbang', damage: 5, kind: 'physical', affinity: 'normal',
      crit: false, heavy: false, pos: { x: 0, y: 0, z: 0 }, hitstop: 0,
    } as never);
    expect(h.mixer.ducks.at(-1)).toMatchObject({ target: 'all-but-player', db: -14, hold: 1.6 });
    expect(h.mixer.lowpasses.get('tinnitus')).toBe(700);
    h.run(1.7);
    expect(h.mixer.lowpasses.has('tinnitus')).toBe(false);
  });

  it('Bitcoin Obama\'s pump and dump speeds the theme up, drops it at the hit, then settles', () => {
    const h = explore();
    for (const id of ['mus_boss_tyrant', 'mus_boss_tyrant_p2']) h.engine.fileMissing(id);
    h.world.add(bossEntity(BOSS, 'duel_obama', 'fight'));
    h.run(2 * frame);
    const theme = h.engine.last('musicBattle')!.h;
    h.event({ type: 'telegraph', entity: BOSS, move: 'pump_and_dump', ticks: 60, unblockable: false });
    expect(theme.rates.at(-1)!.r).toBeCloseTo(1.06, 9);
    h.run(1.05);
    expect(theme.rates.at(-1)!.r).toBeCloseTo(0.9, 9);
    h.run(0.2);
    expect(theme.rates.at(-1)!.r).toBeCloseTo(1, 9);
  });

  it('a wind-up duck is held for the wind-up and released after; the fight\'s end releases everything', () => {
    const h = explore();
    const b = h.world.add(bossEntity(BOSS, 'skyfire_drake', 'fight'));
    h.run(2 * frame);
    h.event({ type: 'telegraph', entity: BOSS, move: 'dive', ticks: 84, unblockable: true });
    expect(h.mixer.holds.get('tension.duck')).toEqual({ target: 'music', db: -3 });
    h.run(84 / 60 + 0.05);
    expect(h.mixer.holds.has('tension.duck')).toBe(false);
    h.event({ type: 'telegraph', entity: BOSS, move: 'dive', ticks: 84, unblockable: true });
    b.boss!.state = 'dead';
    h.event({ type: 'bossDefeated', boss: BOSS });
    expect(h.mixer.holds.has('tension.duck')).toBe(false);
  });
});
