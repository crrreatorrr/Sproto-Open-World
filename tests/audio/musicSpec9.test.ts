import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../src/sim/entity';
import { RISER_SEC, TINNITUS_BY_FLASH } from '../../src/audio/music/bossTension';
import { nextBoundary, T } from '../../src/audio/music/transitions';
import { barPhase, bossEntity, harness, type FakeEntity, type Harness } from './musicFakes';

/**
 * The music director against AUDIO_SPEC §9 ("Music timing" and the mixer modifiers it owns), on the
 * fake clock: region transitions on the next bar at least 0.1 s ahead, the beat past 2.5 s, the decoded
 * loop as the grid's loop, 1.5 s equal-power crossfades without a tempo, boss p1 → p2 on the bar with
 * the place carried and a 0.4 s equal-power crossfade, the cries at the boss, the tinnitus by the
 * "Screen flashes" setting, the Drake's crack, the Unsung's colour changes and the per-family stings.
 */

const frame = 1 / 60 + 1e-9;
const BOSS = 50 as EntityId;
const BAR_SV = 2.4; // mus_explore_sproutvale: 100 BPM, 4/4

function playing(region: Harness['frameOpts']['region'] = 'sproutvale', before?: (h: Harness) => void): Harness {
  const h = harness();
  before?.(h);
  h.frameOpts.region = region;
  h.dir.title();
  h.idle(0.5, 'title');
  h.run(4);
  return h;
}

/** The region change fires: the new track's play, the log entry and the ctx time it fired at. */
function changeRegion(h: Harness, to: Harness['frameOpts']['region'], id: string) {
  h.frameOpts.region = to;
  for (let i = 0; i < 600 && h.engine.played(id).length === 0; i++) h.run(frame);
  const p = h.engine.last(id)!;
  const log = h.logs.filter((l) => l.data?.reason === 'region').at(-1)!;
  return { p, log, firedAt: p.t };
}

describe('§9 region transitions', () => {
  it('go on the next bar at least 0.1 s ahead, whatever the moment the change fires', () => {
    let waits: number[] = [];
    for (let k = 0; k < 150; k += 7) {
      const h = playing();
      h.run(k / 60);
      const sv = h.engine.last('mus_explore_sproutvale')!.h;
      const { p, log } = changeRegion(h, 'town', 'mus_town_bellmere');
      const wait = p.o.at! - p.t;
      expect(barPhase(sv, p.o.at!, BAR_SV), `k ${k}`).toBeLessThan(1e-6);
      expect(wait, `k ${k}`).toBeGreaterThanOrEqual(T.minLead - 1e-9);
      expect(wait, `k ${k}`).toBeLessThanOrEqual(BAR_SV + T.minLead + 1e-9);
      expect(log.data).toMatchObject({ from: 'explore', to: 'explore', q: 'bar' });
      waits.push(wait);
    }
    // Some starts land just before a bar: that bar is skipped for the next.
    waits = waits.sort((a, b) => b - a);
    expect(waits[0]).toBeGreaterThan(BAR_SV - 0.1);
  });

  it('use the next beat when the bar is more than 2.5 s away (the Frostspine: 3.16 s bars)', () => {
    const bar = (4 * 60) / 76;
    const beat = 60 / 76;
    const seen = new Set<string>();
    for (let k = 0; k < 200; k += 9) {
      const h = playing('mountains');
      h.run(k / 60);
      const fs = h.engine.last('mus_explore_frostspine')!.h;
      const { p, log } = changeRegion(h, 'town', 'mus_town_bellmere');
      const wait = p.o.at! - p.t;
      const q = log.data!.q as string;
      seen.add(q);
      expect(wait, `k ${k}`).toBeGreaterThanOrEqual(T.minLead - 1e-9);
      if (q === 'bar') {
        expect(wait, `k ${k}`).toBeLessThanOrEqual(T.maxBarWait + 1e-9);
        expect(barPhase(fs, p.o.at!, bar)).toBeLessThan(1e-6);
      } else {
        expect(q).toBe('beat');
        // The bar was too far: more than 2.5 s from when it fired.
        expect(nextBoundary(p.t, fs.position(), 1, bar, 24 * bar) - p.t, `k ${k}`).toBeGreaterThan(T.maxBarWait);
        expect(barPhase(fs, p.o.at!, beat)).toBeLessThan(1e-6);
        expect(wait).toBeLessThanOrEqual(beat + T.minLead + 1e-9);
      }
    }
    expect([...seen].sort()).toEqual(['bar', 'beat']);
  });

  it('build the bar grid from the decoded loop: a bar is the loop over the manifest\'s bars', () => {
    const DECODED = 75.5; // the manifest says 32 bars of 2.4 s (76.8 s): a decoded bar is 2.359 s
    const h = playing('sproutvale', (x) => x.engine.decoded.set('mus_explore_sproutvale', DECODED));
    const sv = h.engine.last('mus_explore_sproutvale')!.h;
    expect(sv.loopLen).toBe(DECODED);
    // Late in the loop, where the decoded and the manifest's grids are far apart.
    while (sv.position() < 71.65) h.run(frame);
    const { p } = changeRegion(h, 'town', 'mus_town_bellmere');
    const end = sv.offset + (p.o.at! - sv.at) * sv.rate;
    // The bar is the decoded loop over the manifest's 32 bars (2.359 s), and the change lands on it.
    expect(barPhase(sv, p.o.at!, DECODED / 32)).toBeLessThan(1e-6);
    expect(barPhase(sv, p.o.at!, BAR_SV)).toBeGreaterThan(1e-3);
    expect(end % DECODED).toBeLessThan(DECODED);
    expect(p.o.at! - p.t).toBeLessThanOrEqual(DECODED / 32 + T.minLead + 1e-9);
  });

  it('the near-silence and the tinnitus are keyed ducks (the mixer keeps the deepest)', () => {
    const h = playing();
    h.engine.fileMissing('mus_boss_beast');
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'fight'));
    h.run(2 * frame);
    const n = h.mixer.ducks.length;
    h.event({ type: 'bossDefeated', boss: BOSS });
    b.boss!.state = 'dead';
    const blow = h.mixer.ducks.slice(n);
    expect(blow.length).toBe(6);
    for (const d of blow) expect(d.key).toBe('finalBlow');
  });

  it('cross on a 1.5 s equal-power curve when there is no tempo (streamed music)', () => {
    const h = harness();
    h.engine.streamMusic = true;
    h.run(1);
    const sv = h.engine.streams.find((s) => s.id === 'mus_explore_sproutvale')!.h;
    h.frameOpts.region = 'town';
    h.run(T.regionStable + 2 * frame);
    const town = h.engine.streams.find((s) => s.id === 'mus_town_bellmere')!;
    const log = h.logs.filter((l) => l.data?.reason === 'region').at(-1)!;
    expect(log.data).toMatchObject({ q: 'now' });
    h.run(T.gridless + 0.1);
    expect(sv.stopped?.fade).toBe(0.05);
    expect(sv.stopped!.t - town.t).toBeGreaterThanOrEqual(T.gridless - 1e-9);
    expect(sv.stopped!.t - town.t).toBeLessThan(T.gridless + 2 / 60);
    const a = sv.gains.slice(-6);
    const b = town.h.gains;
    expect(b).toHaveLength(6);
    for (let i = 0; i < 6; i++) expect(a[i].g ** 2 + b[i].g ** 2, `step ${i}`).toBeCloseTo(1, 6);
    expect(a[2].g).toBeCloseTo(Math.SQRT1_2, 6);
    expect(b.at(-1)!.g).toBeCloseTo(1, 6);
  });
});

describe('§9 explore, combat and boss keep their transitions', () => {
  it('combat comes in on the beat and goes on combat\'s bar; the boss theme takes over at the fight', () => {
    const h = playing();
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.world.target();
    h.run(frame);
    const c = h.engine.last('mus_combat')!;
    expect(barPhase(ex, c.o.at!, 0.6)).toBeLessThan(1e-6);
    expect(c.o.at! - c.t).toBeGreaterThanOrEqual(T.minLead - 1e-9);
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'intro'));
    h.event({ type: 'bossIntro', boss: BOSS });
    expect(h.state()).toBe('boss_intro');
    b.boss!.state = 'fight';
    h.run(frame);
    expect(h.state()).toBe('boss_p1');
    expect(c.h.stopped?.fade).toBe(T.oldOut);
  });
});

describe('§9 boss p1 → p2', () => {
  function fight(h: Harness, decodedP2?: number): FakeEntity {
    h.engine.fileArrives('mus_boss_beast', { bpm: 120, beatsPerBar: 4, bars: 16 });
    h.engine.fileArrives('mus_boss_beast_p2', { bpm: 120, beatsPerBar: 4, bars: 16 });
    if (decodedP2) h.engine.decoded.set('mus_boss_beast_p2', decodedP2);
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'intro'));
    h.event({ type: 'bossIntro', boss: BOSS });
    b.boss!.state = 'fight';
    h.run(frame);
    return b;
  }

  it('without a generated riser: the next bar, the place carried modulo the p2 loop, a 0.4 s equal-power crossfade', () => {
    const h = playing();
    // No riser, and no intro stinger (the fake stinger never ends, so its dip would stay on).
    for (const id of ['sfx_boss_phase_riser', 'stg_boss_intro', 'stg_boss_intro_beast']) h.engine.fileMissing(id);
    fight(h, 29);
    const theme = h.engine.last('mus_boss_beast')!.h;
    h.event({ type: 'bossPhase', boss: BOSS, phase: 2 });
    h.run(3);
    const lifted = 10 ** (T.phaseLiftDb / 20);
    expect(theme.lastGain).toBeCloseTo(lifted, 6);
    // Late in p1's 32 s loop, past p2's 29 s one, so the modulo matters (the bar is at 30 s).
    while (theme.position() < 29.2) h.run(frame);
    const t3 = h.clock.t;
    h.event({ type: 'bossPhase', boss: BOSS, phase: 3 });
    expect(h.state()).toBe('boss_p2');
    const p2 = h.engine.last('mus_boss_beast_p2')!;
    const at = p2.o.at!;
    expect(barPhase(theme, at, 2)).toBeLessThan(1e-6);
    expect(at - t3).toBeGreaterThanOrEqual(T.minLead - 1e-9);
    expect(at - t3).toBeLessThanOrEqual(2 + T.minLead + 1e-9);
    const p1At = (theme.offset + (at - theme.at) * theme.rate) % 32;
    expect(p1At).toBeCloseTo(30, 6);
    expect(p2.o.offset).toBeCloseTo(1, 6);
    expect(p2.o.gain).toBe(0);
    h.run(at - h.clock.t + T.phaseXfade + 0.05);
    expect(theme.stopped?.fade).toBe(0.05);
    expect(theme.stopped!.t).toBeGreaterThanOrEqual(at + T.phaseXfade - 1e-9);
    const a = theme.gains.slice(-6);
    const b = p2.h.gains;
    expect(b).toHaveLength(6);
    // Equal power at the theme's lifted level: the two together keep its power at every step.
    for (let i = 0; i < 6; i++) expect((a[i].g ** 2 + b[i].g ** 2) / lifted ** 2, `step ${i}`).toBeCloseTo(1, 6);
    expect(b.at(-1)!.g).toBeCloseTo(lifted, 6);
    expect(b.every((g) => g.ramp! <= T.phaseXfade / 6 + 1e-9)).toBe(true);
  });

  it('with a generated riser: the first bar a whole riser ahead, the riser ending on it', () => {
    const h = playing();
    h.engine.fileArrives('sfx_boss_phase_riser');
    fight(h);
    h.run(1.3);
    const t3 = h.clock.t;
    h.event({ type: 'bossPhase', boss: BOSS, phase: 3 });
    const p2 = h.engine.last('mus_boss_beast_p2')!;
    const riser = h.engine.last('sfx_boss_phase_riser')!;
    expect(RISER_SEC).toBe(4);
    expect(riser.o.at! + RISER_SEC).toBeCloseTo(p2.o.at!, 9);
    expect(p2.o.at! - t3).toBeGreaterThanOrEqual(RISER_SEC + T.minLead - 1e-9);
    expect(p2.o.at! - t3).toBeLessThanOrEqual(RISER_SEC + T.minLead + 2 + 1e-9);
  });
});

describe('the boss\'s cries play at the boss', () => {
  it('the intro cry follows the boss; the death plays where it was last seen', () => {
    const h = playing();
    h.engine.fileArrives('sfx_boss_scrapjaw_intro');
    h.engine.fileArrives('sfx_boss_scrapjaw_death');
    expect(h.engine.def('sfx_boss_scrapjaw_intro')!.spatial).toBeDefined();
    expect(h.engine.def('sfx_boss_scrapjaw_death')!.spatial).toBeDefined();
    const b = h.world.add(bossEntity(BOSS, 'scrapjaw', 'intro'));
    h.run(frame);
    h.event({ type: 'bossIntro', boss: BOSS });
    const cry = h.engine.last('sfx_boss_scrapjaw_intro')!;
    expect(cry.o.pos).toEqual({ x: 110, y: 0, z: 100 });
    b.tf!.pos = { x: 120, y: 1, z: 90 };
    expect(cry.o.follow!()).toEqual({ x: 120, y: 1, z: 90 });
    b.boss!.state = 'fight';
    h.run(frame);
    h.event({ type: 'bossDefeated', boss: BOSS });
    h.world.remove(BOSS);
    h.run(0.3);
    const death = h.engine.last('sfx_boss_scrapjaw_death')!;
    expect(death.o.follow!()).toEqual({ x: 120, y: 1, z: 90 });
    expect(death.o.pos).toEqual({ x: 120, y: 1, z: 90 });
  });

  it('every boss intro and death cry is spatial in the manifest', () => {
    const h = harness();
    const ids: string[] = [];
    for (const def of ['scrapjaw', 'burrow', 'drake', 'tinubu', 'obama', 'broccoli', 'glowie', 'hex', 'warden', 'unsung']) {
      ids.push(`sfx_boss_${def}_intro`, `sfx_boss_${def}_death`);
    }
    for (const id of [...ids, 'sfx_boss_beast_death']) expect(h.engine.def(id)?.spatial, id).toBeDefined();
    // The music-timed sounds stay centred.
    for (const id of ['sfx_boss_intro_impact', 'sfx_boss_phase_riser', 'sfx_boss_phase_hit']) expect(h.engine.def(id)?.spatial, id).toBeUndefined();
  });

  it('a dungeon encounter boss (no entity) cries centred', () => {
    const h = harness();
    h.frameOpts.mode = 'dungeon';
    h.frameOpts.region = null;
    h.run(1);
    h.engine.fileArrives('sfx_boss_tinubu_intro');
    h.dungeon({ type: 'encounterStarted', encounterId: 'boss', enemies: [], boss: 'mega_tinubu' });
    expect(h.engine.last('sfx_boss_tinubu_intro')!.o.pos).toBeUndefined();
  });
});

describe('the tinnitus softens with "Screen flashes"', () => {
  function flashbang(flash: 'full' | 'reduced' | 'off') {
    const h = playing();
    h.engine.fileArrives('sfx_tinnitus');
    h.dir.settings({ masterVolume: 1, musicVolume: 1, sfxVolume: 1, ambienceVolume: 1, uiVolume: 1, voiceVolume: 1, muted: false, flash });
    h.world.add(bossEntity(BOSS, 'glowie', 'fight'));
    h.run(2 * frame);
    const n = h.mixer.ducks.length;
    h.event({
      type: 'hit', attacker: BOSS, target: 1 as EntityId, move: 'flashbang', damage: 5, kind: 'physical', affinity: 'normal',
      crit: false, heavy: false, pos: { x: 0, y: 0, z: 0 }, hitstop: 0,
    } as never);
    return { h, duck: h.mixer.ducks.slice(n), ring: h.engine.played('sfx_tinnitus') };
  }

  it('full: −14 dB for 1.6 s, a 700 Hz low-pass and the ring', () => {
    const { h, duck, ring } = flashbang('full');
    expect(duck).toEqual([expect.objectContaining({ target: 'all-but-player', db: -14, hold: 1.6, key: 'tinnitus' })]);
    expect(h.mixer.lowpasses.get('tinnitus')).toBe(700);
    expect(ring).toHaveLength(1);
    expect(ring[0].o.gain).toBe(1);
  });

  it('reduced: shallower and shorter, a gentler low-pass, the ring at half', () => {
    const { h, duck, ring } = flashbang('reduced');
    expect(duck).toEqual([expect.objectContaining({ target: 'all-but-player', db: TINNITUS_BY_FLASH.reduced.db, hold: TINNITUS_BY_FLASH.reduced.hold })]);
    expect(TINNITUS_BY_FLASH.reduced.db).toBeGreaterThan(-14);
    expect(h.mixer.lowpasses.get('tinnitus')).toBe(1400);
    expect(ring[0].o.gain).toBe(0.5);
    h.run(TINNITUS_BY_FLASH.reduced.hold + 0.05);
    expect(h.mixer.lowpasses.has('tinnitus')).toBe(false);
  });

  it('off: only a short dip, no low-pass and no ring', () => {
    const { h, duck, ring } = flashbang('off');
    expect(duck).toEqual([expect.objectContaining({ target: 'all-but-player', db: -4, hold: 0.4 })]);
    expect(h.mixer.lowpassLog.some((l) => l.key === 'tinnitus' && l.hz !== null)).toBe(false);
    expect(ring).toHaveLength(0);
  });
});

describe('cheap extras that were not built', () => {
  it('the Drake\'s reflected-fireball crack ducks the music (−4 dB, at most every 0.5 s)', () => {
    const h = playing();
    h.world.add(bossEntity(BOSS, 'skyfire_drake', 'fight'));
    h.run(2 * frame);
    const n = h.mixer.ducks.length;
    h.event({ type: 'cue', cue: 'crack', entity: BOSS });
    expect(h.mixer.ducks.slice(n)).toEqual([expect.objectContaining({ target: 'music', db: -4 })]);
    h.event({ type: 'cue', cue: 'crack', entity: BOSS });
    expect(h.mixer.ducks.length - n).toBe(1);
    h.run(0.6);
    h.event({ type: 'cue', cue: 'crack', entity: BOSS });
    expect(h.mixer.ducks.length - n).toBe(2);
    // Another entity's crack, or another cue on the Drake, does nothing.
    h.run(0.6);
    h.event({ type: 'cue', cue: 'crack', entity: 7 as EntityId });
    h.event({ type: 'cue', cue: 'roar', entity: BOSS });
    expect(h.mixer.ducks.length - n).toBe(2);
  });

  it('a wind-up shorter than the riser starts it part-way in, so it ends with the wind-up', () => {
    const h = playing();
    h.engine.fileArrives('sfx_boss_phase_riser');
    h.world.add(bossEntity(BOSS, 'skyfire_drake', 'fight'));
    h.run(2 * frame);
    const t = h.clock.t;
    h.event({ type: 'telegraph', entity: BOSS, move: 'dive', ticks: 84, unblockable: true });
    const r = h.engine.last('sfx_boss_phase_riser')!;
    expect(r.o.at).toBeCloseTo(t, 9);
    expect(r.o.offset).toBeCloseTo(RISER_SEC - 84 / 60, 9);
  });

  it('the Unsung: a riser and the hit at each colour change (its health phases), _p2 at the last', () => {
    const h = playing();
    for (const id of ['sfx_boss_phase_riser', 'sfx_boss_phase_hit']) h.engine.fileArrives(id);
    const u = h.world.add({ ...bossEntity(77, 'unsung', null) });
    u.tf!.pos = { x: 110, y: 0, z: 100 };
    h.run(frame);
    expect(h.dir.bossFamily).toBe('unsung');
    h.run(2);
    expect(h.state()).toBe('boss_p1');
    u.vitals!.hp = 600;
    h.run(frame);
    expect(h.engine.played('sfx_boss_phase_riser')).toHaveLength(1);
    expect(h.engine.played('sfx_boss_phase_hit')).toHaveLength(1);
    h.run(6);
    u.vitals!.hp = 300;
    h.run(frame);
    expect(h.engine.played('sfx_boss_phase_riser')).toHaveLength(2);
    expect(h.engine.played('sfx_boss_phase_hit')).toHaveLength(2);
    expect(h.state()).toBe('boss_p2');
  });

  it('per-family intro stings are in the manifest and play once they exist; the shared one until then', () => {
    const h = playing();
    for (const f of ['beast', 'sky', 'tyrant', 'arcane', 'unsung']) {
      const d = h.engine.def(`stg_boss_intro_${f}`);
      expect(d, f).toMatchObject({ bus: 'music', dir: 'stinger', scope: `boss:${f}`, loop: false });
      expect(d!.fallback, f).toBeUndefined();
    }
    h.engine.fileArrives('stg_boss_intro');
    h.engine.fileMissing('stg_boss_intro_sky');
    h.world.add(bossEntity(BOSS, 'skyfire_drake', 'intro'));
    h.event({ type: 'bossIntro', boss: BOSS });
    expect(h.engine.played('stg_boss_intro')).toHaveLength(1);
    const h2 = playing();
    h2.engine.fileArrives('stg_boss_intro');
    h2.engine.fileArrives('stg_boss_intro_sky');
    h2.world.add(bossEntity(BOSS, 'skyfire_drake', 'intro'));
    h2.event({ type: 'bossIntro', boss: BOSS });
    expect(h2.engine.played('stg_boss_intro_sky')).toHaveLength(1);
    expect(h2.engine.played('stg_boss_intro')).toHaveLength(0);
  });
});
