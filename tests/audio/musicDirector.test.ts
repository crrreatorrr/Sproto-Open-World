import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../src/sim/entity';
import { COMBAT_HOLD_TICKS } from '../../src/audio/music/MusicDirector';
import { COLLAPSE_SEC, Stingers } from '../../src/audio/music/stingers';
import {
  bossTracks, COMBAT_TRACKS, DEFAULT_TRACKS, DUNGEON_TRACKS, gridOf, MENU_TRACKS, pick, playable, REGION_TRACKS,
} from '../../src/audio/music/tracks';
import { nextBoundary, quantise, Scheduler, T } from '../../src/audio/music/transitions';
import { barPhase, bossEntity, Clock, FakeEngine, FakeMixer, harness, type Harness } from './musicFakes';

/**
 * MusicDirector v2 (docs/audio/SOUND_ARCHITECTURE.md §3.8), rows 1–5, 12, 13 and 15–17 of the
 * transition table, the bar maths and the stingers, on a fake engine and clock. The boss rows (6–11,
 * 14) are in bossTension.test.ts. (The old Howler-mock tests went with the old MusicDirector; the
 * hidden-tab case, QA OW-020, is the mixer's now: §3.17.)
 */

const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const frame = 1 / 60 + 1e-9;

/** Title, then Play: the explore track is playing (returns its voice). */
function playing(region: Harness['frameOpts']['region'] = 'sproutvale'): Harness {
  const h = harness();
  h.frameOpts.region = region;
  h.dir.title();
  h.idle(0.5, 'title');
  h.run(4);
  return h;
}

describe('quantisation (the bar maths)', () => {
  it('finds the next bar at 70, 100 and 140 BPM', () => {
    const bar70 = (4 * 60) / 70;
    expect(nextBoundary(0, 0.5, 1, bar70, 20 * bar70)).toBeCloseTo(bar70 - 0.5, 9);
    const bar100 = 2.4;
    expect(nextBoundary(5, 1.0, 1, bar100, 32 * bar100)).toBeCloseTo(5 + 1.4, 9);
    const beat140 = 60 / 140;
    expect(nextBoundary(0, 0.1, 1, beat140, 40 * 4 * beat140)).toBeCloseTo(beat140 - 0.1, 9);
  });

  it('skips a boundary closer than 0.1 s (§9), and wraps at the loop end', () => {
    expect(T.minLead).toBe(0.1);
    expect(nextBoundary(0, 2.39, 1, 2.4, 76.8)).toBeCloseTo(2.41, 9);
    expect(nextBoundary(0, 2.31, 1, 2.4, 76.8)).toBeCloseTo(2.49, 9);
    expect(nextBoundary(0, 2.29, 1, 2.4, 76.8)).toBeCloseTo(0.11, 9);
    // The Frostspine's last bar is 60 ms short: the loop's end is a boundary, then bar 1 of the next loop.
    const bar76 = (4 * 60) / 76;
    expect(nextBoundary(0, 75.6, 1, bar76, 75.7286)).toBeCloseTo(0.1286, 6);
    expect(nextBoundary(0, 75.67, 1, bar76, 75.7286)).toBeCloseTo(75.7286 - 75.67 + bar76, 6);
    // A position past the loop wraps.
    expect(nextBoundary(0, 76.8 + 1, 1, 2.4, 76.8)).toBeCloseTo(1.4, 9);
  });

  it('scales by the playback rate', () => {
    expect(nextBoundary(0, 1, 0.94, 2.4, 76.8)).toBeCloseTo(1.4 / 0.94, 9);
  });

  it('a bar more than 2.5 s away falls back to the beat (§9); no tempo means now', () => {
    expect(T.maxBarWait).toBe(2.5);
    const g = { beatLen: 60 / 70, barLen: (4 * 60) / 70, loopLen: (20 * 4 * 60) / 70 };
    const q = quantise(0, { grid: g, pos: 0.01, rate: 1 }, 'bar');
    expect(q.q).toBe('beat');
    expect(q.at).toBeCloseTo(g.beatLen - 0.01, 9);
    // 2.63 s to the bar: the beat (the one 57 ms ahead is under 0.1 s, so the one after).
    expect(quantise(0, { grid: g, pos: 0.8, rate: 1 }, 'bar')).toEqual({ at: expect.closeTo(2 * g.beatLen - 0.8, 9), q: 'beat', gridless: false });
    // 2.43 s: the bar.
    expect(quantise(0, { grid: g, pos: 1.0, rate: 1 }, 'bar')).toEqual({ at: expect.closeTo(g.barLen - 1.0, 9), q: 'bar', gridless: false });
    expect(quantise(3, { grid: null, pos: 1, rate: 1 }, 'bar')).toEqual({ at: 3, q: 'now', gridless: true });
  });

  it('the scheduler runs due jobs in time order', () => {
    const s = new Scheduler();
    const out: number[] = [];
    s.at(2, () => out.push(2));
    s.at(1, () => out.push(1), 'x');
    s.at(3, () => out.push(3));
    s.pump(2.5);
    expect(out).toEqual([1, 2]);
    s.cancel('x');
    s.pump(5);
    expect(out).toEqual([1, 2, 3]);
  });
});

describe('the track maps and the music manifest', () => {
  it('the eight generated tracks have their tempo and length', () => {
    const e = new FakeEngine(new Clock(), new FakeMixer(new Clock()));
    const records = JSON.parse(fs.readFileSync('docs/audio/generated/00_music_regions.json', 'utf8')) as { id: string; bpm: number; bars: number; measured: { duration: number } }[];
    expect(records).toHaveLength(8);
    for (const r of records) {
      const d = e.def(r.id);
      expect(d?.status, r.id).toBe('new');
      expect(d?.music?.bpm, r.id).toBe(r.bpm);
      expect(d?.music?.bars, r.id).toBe(r.bars);
      // The loop the director quantises on is never longer than the file.
      expect(gridOf(d)!.loopLen, r.id).toBeLessThanOrEqual(r.measured.duration + 0.03);
    }
  });

  it('every region, the menu, dungeons and combat resolve to a generated track today', () => {
    const e = new FakeEngine(new Clock(), new FakeMixer(new Clock()));
    for (const [r, chain] of Object.entries(REGION_TRACKS)) expect(pick(e, chain), r).toMatch(/^mus_/);
    expect(pick(e, MENU_TRACKS)).toBe('mus_title');
    expect(pick(e, DUNGEON_TRACKS)).toBe('mus_dungeon_rootdeep');
    expect(pick(e, DEFAULT_TRACKS)).toBe('mus_explore_sproutvale');
    expect(pick(e, COMBAT_TRACKS)).toBe('mus_combat');
    expect(pick(e, REGION_TRACKS.pacha)).toBe(playable(e.def('mus_pacha')) ? 'mus_pacha' : 'mus_explore_maple');
    expect(pick(e, REGION_TRACKS.waterfalls)).toBe(pick(e, REGION_TRACKS.river));
  });

  it('a boss theme not generated yet falls back to the legacy musicBattle, and plays itself once it exists', () => {
    const e = new FakeEngine(new Clock(), new FakeMixer(new Clock()));
    // Every family's themes are generated now (the beast's at 152 BPM, 40 bars) and play themselves.
    expect(e.def('mus_boss_beast')).toMatchObject({ status: 'new', music: { bpm: 152, beatsPerBar: 4, bars: 40 } });
    for (const f of ['beast', 'sky', 'tyrant', 'arcane', 'unsung'] as const) {
      expect(pick(e, bossTracks(f).base), f).toMatch(/^mus_/);
      expect(pick(e, bossTracks(f).p2), f).toMatch(/^mus_.*_p2$/);
    }
    // Without their files, the legacy loop stands in and phase 3 has no _p2.
    for (const f of ['beast', 'sky', 'tyrant', 'arcane', 'unsung'] as const) {
      for (const id of [...bossTracks(f).base, ...bossTracks(f).p2]) if (/^mus_(boss|unsung)/.test(id)) e.fileMissing(id);
    }
    for (const f of ['beast', 'sky', 'tyrant', 'arcane', 'unsung'] as const) {
      expect(pick(e, bossTracks(f).base), f).toBe('musicBattle');
      expect(pick(e, bossTracks(f).p2), f).toBeNull();
    }
    expect(e.def('musicBattle')?.music?.loopEnd).toBeCloseTo(15.978, 3);
    e.fileArrives('mus_boss_sky', { bpm: 120, beatsPerBar: 4, bars: 16 });
    expect(pick(e, bossTracks('sky').base)).toBe('mus_boss_sky');
    // Not decoded yet: a ready fallback goes first.
    e.notReady.add('mus_boss_sky');
    expect(pick(e, bossTracks('sky').base, true)).toBe('musicBattle');
    expect(playable(e.def('mus_boss_beast'))).toBe(false);
  });
});

describe('row 1: off → menu', () => {
  it('waits for the context to run and the title track to decode, then fades in over 2 s', () => {
    const h = harness();
    h.mixer.locked = true;
    h.dir.title();
    h.idle(0.5, 'title');
    expect(h.engine.played('mus_title')).toHaveLength(0);
    h.mixer.locked = false;
    h.engine.notReady.add('mus_title');
    h.idle(0.2, 'title');
    expect(h.engine.played('mus_title')).toHaveLength(0);
    expect(h.engine.loads).toContain('boot');
    h.engine.notReady.delete('mus_title');
    h.idle(frame, 'title');
    const m = h.engine.last('mus_title')!;
    expect(m.o).toMatchObject({ loop: true, fadeIn: T.menuIn, offset: 0 });
    expect(m.o.at).toBeCloseTo(h.clock.t, 9);
    expect(h.state()).toBe('menu');
    expect(h.transitions()).toEqual(['off→menu']);
  });
});

describe('row 2: menu → explore', () => {
  it('on Play the title goes out on its bar and the region track comes in on the same bar', () => {
    const h = harness();
    h.dir.title();
    h.idle(1, 'title');
    const title = h.engine.last('mus_title')!.h;
    h.run(frame);
    expect(h.state()).toBe('explore');
    expect(h.transitions()).toContain('menu→explore');
    const ex = h.engine.last('mus_explore_sproutvale')!;
    const bar84 = (4 * 60) / 84;
    expect(barPhase(title, ex.o.at!, bar84)).toBeLessThan(1e-6);
    expect(ex.o.at! - h.clock.t).toBeGreaterThan(0);
    expect(ex.o).toMatchObject({ loop: true, fadeIn: T.exploreIn, offset: 0 });
    h.run(3);
    expect(title.stopped?.fade).toBe(T.menuOut);
    expect(title.stopped!.t).toBeGreaterThanOrEqual(ex.o.at! - 1e-9);
  });

  it('with no title (a dev page) the explore track simply fades in', () => {
    const h = harness();
    h.run(frame);
    const ex = h.engine.last('mus_explore_sproutvale')!;
    expect(ex.o.fadeIn).toBe(T.menuIn);
    expect(h.transitions()[0]).toBe('off→explore');
  });

  it('waits for the region track to decode', () => {
    const h = harness();
    h.engine.notReady.add('mus_explore_sproutvale');
    h.run(1);
    expect(h.engine.played('mus_explore_sproutvale')).toHaveLength(0);
    expect(h.engine.loads).toContain('region:sproutvale');
    h.engine.notReady.clear();
    h.run(frame);
    expect(h.engine.played('mus_explore_sproutvale')).toHaveLength(1);
  });
});

describe('row 3: region → region', () => {
  it('changes only after the new region holds for 3 s, then crossfades on the bar over 4 s', () => {
    const h = playing();
    // No discovery stinger here (its dip would hide the crossfade's gains): that has its own test.
    h.engine.fileMissing('stg_region_discover');
    const sv = h.engine.last('mus_explore_sproutvale')!.h;
    h.frameOpts.region = 'town';
    h.run(2.5);
    // Back and forth at the border: no flapping.
    h.frameOpts.region = 'sproutvale';
    h.run(0.5);
    h.frameOpts.region = 'town';
    h.run(2.9);
    expect(h.engine.played('mus_town_bellmere')).toHaveLength(0);
    h.run(0.2);
    const town = h.engine.last('mus_town_bellmere')!;
    expect(barPhase(sv, town.o.at!, 2.4)).toBeLessThan(1e-6);
    expect(town.o.at! - town.t).toBeLessThanOrEqual(2.4 + 1e-9);
    h.run(town.o.at! - h.clock.t + T.regionXfade + 0.1);
    expect(sv.stopped).not.toBeNull();
    expect(sv.gains.at(-1)!.g).toBeCloseTo(0, 6);
    expect(town.h.lastGain).toBeCloseTo(1, 6);
    // Equal power: halfway, both are near −3 dB.
    const mid = town.h.gains[2].g ** 2 + sv.gains[2].g ** 2;
    expect(mid).toBeCloseTo(1, 6);
    expect(h.transitions().filter((t) => t === 'explore→explore')).toHaveLength(2);
  });

  it('is a no-op when two regions share a track (the Willowrun and the Veilfalls)', () => {
    const h = playing('river');
    const n = h.engine.plays.length;
    h.frameOpts.region = 'waterfalls';
    h.run(5);
    expect(h.engine.plays.slice(n).filter((p) => p.id.startsWith('mus_'))).toHaveLength(0);
  });

  it('plays the discovery stinger on the first arrival in a new region (not the starting one)', () => {
    const h = playing();
    h.engine.fileArrives('stg_region_discover');
    expect(h.engine.played('stg_region_discover')).toHaveLength(0);
    h.frameOpts.region = 'town';
    h.run(3.2);
    expect(h.engine.played('stg_region_discover')).toHaveLength(1);
    h.frameOpts.region = 'sproutvale';
    h.run(4);
    h.frameOpts.region = 'town';
    h.run(4);
    expect(h.engine.played('stg_region_discover')).toHaveLength(1);
  });
});

describe('rows 4 and 5: combat', () => {
  it('row 4: on the beat, explore drops to silence (still running) and combat starts from bar 1', () => {
    const h = playing();
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.world.target();
    h.run(frame);
    expect(h.state()).toBe('combat');
    const c = h.engine.last('mus_combat')!;
    expect(barPhase(ex, c.o.at!, 0.6)).toBeLessThan(1e-6);
    expect(c.o).toMatchObject({ loop: true, offset: 0, fadeIn: T.combatIn });
    h.run(1);
    expect(ex.gains.at(-1)).toMatchObject({ g: 0, ramp: T.exploreToSilence });
    expect(ex.gains.at(-1)!.t).toBeGreaterThanOrEqual(c.o.at! - 1e-9);
    expect(ex.stopped).toBeNull();
  });

  it('row 5: 8 s after the last targeting, on combat\'s bar, the same explore voice comes back', () => {
    const h = playing();
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.world.target();
    h.run(frame);
    const c = h.engine.last('mus_combat')!.h;
    const targetedAt = h.world.now - 1;
    // Still in combat until the hold runs out.
    while (h.world.now < targetedAt + COMBAT_HOLD_TICKS - 1) h.run(frame);
    expect(h.state()).toBe('combat');
    h.run(2 * frame);
    expect(h.state()).toBe('explore');
    expect(h.transitions()).toContain('combat→explore');
    h.run(2);
    expect(c.stopped?.fade).toBe(T.combatOut);
    const at = c.stopped!.t;
    expect(barPhase(c, at, (4 * 60) / 140)).toBeLessThan(1 / 60 + 1e-6);
    expect(ex.gains.at(-1)).toMatchObject({ g: 1, ramp: T.exploreBack });
    expect(ex.stopped).toBeNull();
    // No new explore voice: it resumed where it was.
    expect(h.engine.played('mus_explore_sproutvale')).toHaveLength(1);
  });

  it('does not flap while enemies keep targeting', () => {
    const h = playing();
    for (let i = 0; i < 6; i++) {
      h.world.target();
      h.run(3);
    }
    expect(h.engine.played('mus_combat')).toHaveLength(1);
    expect(h.transitions().filter((t) => t === 'combat→explore')).toHaveLength(0);
  });

  it('Pacha fights use the Pacha combat track when it exists, else the plain one', () => {
    const h = playing('pacha');
    h.world.target();
    h.run(frame);
    expect(h.engine.played('mus_pacha_combat')).toHaveLength(1);
    expect(h.engine.played('mus_combat')).toHaveLength(0);
    // Without its file the chain falls back to the plain combat track.
    const g = playing('pacha');
    g.engine.fileMissing('mus_pacha_combat');
    g.world.target();
    g.run(frame);
    expect(g.engine.played('mus_combat')).toHaveLength(1);
    expect(g.engine.played('mus_pacha_combat')).toHaveLength(0);
  });
});

describe('rows 12 and 13: defeat and respawn', () => {
  it('my death cuts the music in 0.4 s; the respawn brings explore back a second later from its kept bar', () => {
    const h = playing();
    h.run(5);
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    const pos = ex.position();
    h.world.player.vitals!.hp = 0;
    h.event({ type: 'death', entity: 1 as EntityId, killer: null });
    expect(h.state()).toBe('defeat');
    expect(ex.stopped?.fade).toBe(T.defeatOut);
    expect(h.engine.musicPlaying()).toHaveLength(0);
    h.run(2);
    expect(h.state()).toBe('defeat');
    h.world.player.vitals!.hp = 100;
    const t = h.clock.t;
    h.event({ type: 'respawn', entity: 1 as EntityId });
    expect(h.state()).toBe('explore');
    const back = h.engine.last('mus_explore_sproutvale')!;
    expect(back.h).not.toBe(ex);
    expect(back.o.at).toBeCloseTo(t + T.respawnDelay, 9);
    expect(back.o.fadeIn).toBe(T.respawnIn);
    expect(back.o.offset).toBeCloseTo(Math.floor(pos / 2.4) * 2.4, 6);
    expect(h.engine.played('sfx_player_respawn').length + h.engine.played('bossRise').length).toBe(1);
    expect(h.transitions()).toEqual(expect.arrayContaining(['explore→defeat', 'defeat→explore']));
  });
});

describe('row 15: quit to the title', () => {
  it('everything out over a second, holds dropped, then the title again', () => {
    const h = playing();
    h.world.target();
    h.run(1);
    h.dir.mix('paused');
    expect(h.mixer.holds.has('pause.music')).toBe(true);
    const live = h.engine.musicPlaying();
    expect(live.length).toBeGreaterThan(0);
    h.dir.end();
    expect(h.state()).toBe('off');
    for (const p of live) expect(p.h.stopped?.fade).toBe(T.endOut);
    expect(h.mixer.holds.size).toBe(0);
    h.dir.title();
    h.idle(frame, 'title');
    expect(h.state()).toBe('menu');
    expect(h.engine.played('mus_title')).toHaveLength(2);
  });
});

describe('row 16: the dream', () => {
  it('without mus_dream the region track slows and closes in; low lucidity darkens it', () => {
    const h = playing();
    h.engine.fileMissing('mus_dream');
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.world.dreaming = true;
    h.world.lucidity = 80;
    h.run(frame);
    expect(ex.rates.at(-1)).toMatchObject({ r: 0.94, ramp: T.dreamXfade });
    expect(h.mixer.lowpasses.get('dream')).toBe(2200);
    expect(h.mixer.lowpasses.has('dreamLucid')).toBe(false);
    h.world.lucidity = 20;
    h.run(frame);
    expect(h.mixer.lowpasses.get('dreamLucid')).toBe(1500);
    h.world.dreaming = false;
    h.world.lucidity = 0;
    h.run(frame);
    expect(ex.rates.at(-1)!.r).toBe(1);
    expect(h.mixer.lowpasses.size).toBe(0);
    expect(h.engine.played('mus_explore_sproutvale')).toHaveLength(1);
  });

  it('with mus_dream it crossfades now, over 2 s, both ways', () => {
    const h = playing();
    h.engine.fileArrives('mus_dream', { bpm: 72, beatsPerBar: 4, bars: 16 });
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.world.dreaming = true;
    h.run(frame);
    const d = h.engine.last('mus_dream')!;
    expect(d.o.at).toBeCloseTo(h.clock.t, 9);
    h.run(T.dreamXfade + 0.1);
    expect(ex.stopped).not.toBeNull();
    expect(d.h.lastGain).toBeCloseTo(1, 6);
    h.world.dreaming = false;
    h.run(frame);
    const back = h.engine.last('mus_explore_sproutvale')!;
    expect(back.h).not.toBe(ex);
    expect(back.o.at).toBeCloseTo(h.clock.t, 9);
  });
});

describe('row 17: dungeons', () => {
  it('encounters fight like camps; the dungeon clear plays the quest stinger', () => {
    const h = harness();
    h.frameOpts.mode = 'dungeon';
    h.frameOpts.region = null;
    h.run(1);
    expect(h.engine.played('mus_dungeon_rootdeep')).toHaveLength(1);
    h.dungeon({ type: 'encounterStarted', encounterId: 'e1', enemies: [] });
    h.run(frame);
    expect(h.state()).toBe('combat');
    h.dungeon({ type: 'encounterCleared', encounterId: 'e1' });
    h.run(frame);
    expect(h.state()).toBe('explore');
    h.dungeon({ type: 'dungeonCleared', dungeonId: 'L01' as never, rewardXp: 0, rewardSprouts: 0, unlockAbility: null as never });
    expect(h.engine.played('stg_quest_complete')).toHaveLength(1);
  });

  it('a boss encounter is a tyrant fight: intro, theme, victory on the clear', () => {
    const h = harness();
    h.frameOpts.mode = 'dungeon';
    h.frameOpts.region = null;
    h.run(1);
    h.dungeon({ type: 'encounterStarted', encounterId: 'boss', enemies: [], boss: 'bigObama' });
    expect(h.state()).toBe('boss_intro');
    expect(h.dir.bossFamily).toBe('tyrant');
    h.run(2);
    expect(h.state()).toBe('boss_p1');
    expect(h.engine.played('mus_boss_tyrant')).toHaveLength(1);
    h.dungeon({ type: 'encounterCleared', encounterId: 'boss', boss: 'bigObama' });
    expect(h.state()).toBe('victory');
  });
});

describe('stingers', () => {
  function rig() {
    const clock = new Clock();
    const mixer = new FakeMixer(clock);
    const engine = new FakeEngine(clock, mixer);
    const sched = new Scheduler();
    const log: string[] = [];
    let dipped = 0;
    const s = new Stingers(engine, sched, { onStart: () => dipped++, onIdle: () => dipped--, log: (w) => log.push(w) });
    const tick = (sec: number) => {
      clock.t += sec;
      sched.pump(clock.t);
    };
    return { clock, engine, sched, s, log, tick, dipped: () => dipped };
  }

  it('level up and quest complete on one tick collapse into the quest stinger (either order)', () => {
    const r = rig();
    r.s.play('stg_level_up');
    const lv = r.engine.last('stg_level_up')!.h;
    r.tick(0.2);
    r.s.play('stg_quest_complete');
    expect(lv.stopped).not.toBeNull();
    expect(r.s.current).toBe('stg_quest_complete');
    expect(r.log).toContain('stinger collapsed');
    const r2 = rig();
    r2.s.play('stg_quest_complete');
    expect(r2.s.play('stg_level_up')).toBe(false);
    expect(r2.engine.played('stg_level_up')).toHaveLength(0);
  });

  it('a lower one is dropped, an equal one waits (at most one), and the same one twice in 1.5 s plays once', () => {
    const r = rig();
    r.engine.fileArrives('stg_dream_enter');
    r.engine.fileArrives('stg_dream_wake');
    r.s.play('stg_victory');
    expect(r.s.play('stg_level_up')).toBe(false);
    r.tick(COLLAPSE_SEC + 0.5);
    expect(r.s.play('stg_victory')).toBe(true); // equal: queued
    const v = r.engine.played('stg_victory');
    expect(v).toHaveLength(1);
    expect(r.s.play('stg_victory')).toBe(false); // the queue holds one
    v[0].h.end();
    expect(r.engine.played('stg_victory')).toHaveLength(2);
    const r2 = rig();
    r2.engine.fileArrives('stg_dream_enter');
    r2.s.play('stg_dream_enter');
    r2.tick(0.5);
    expect(r2.s.play('stg_dream_enter')).toBe(false);
  });

  it('dips the track while one plays, and a skipped one (no file, no fallback) dips nothing', () => {
    const r = rig();
    r.engine.fileMissing('stg_region_discover');
    expect(r.s.play('stg_region_discover')).toBe(false);
    expect(r.dipped()).toBe(0);
    r.s.play('stg_level_up');
    expect(r.dipped()).toBe(1);
    r.engine.last('stg_level_up')!.h.end();
    expect(r.dipped()).toBe(0);
    expect(r.s.current).toBeNull();
  });

  it('the director dips the music track −8 dB in 50 ms under a stinger, holds it, and lifts it over 500 ms (§9)', () => {
    const h = playing();
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.event({ type: 'levelUp', entity: 1 as EntityId, level: 2, points: 1 });
    expect(h.dir.stinger).toBe('stg_level_up');
    expect(ex.gains.at(-1)).toMatchObject({ g: expect.closeTo(10 ** (-8 / 20), 6), ramp: 0.05 });
    const n = ex.gains.length;
    h.run(1);
    expect(ex.gains.length).toBe(n);
    h.engine.last('stg_level_up')!.h.end();
    expect(ex.gains.at(-1)).toMatchObject({ g: expect.closeTo(1, 6), ramp: 0.5 });
    expect(h.dir.stinger).toBeNull();
  });
});

describe('modifiers', () => {
  it('pause holds the music −8 dB under a 900 Hz low-pass and ambience −10 dB (§9), effects −12 dB', () => {
    const h = playing();
    h.idle(0.1, 'paused');
    expect(h.mixer.holds.get('pause.music')).toEqual({ target: 'music', db: -8 });
    expect(h.mixer.holds.get('pause.sfx')).toEqual({ target: 'sfx', db: -12 });
    expect(h.mixer.holds.get('pause.ambience')).toEqual({ target: 'ambience', db: -10 });
    expect(h.mixer.lowpasses.get('pause')).toBe(900);
    expect(h.mixer.lowpassLog.filter((l) => l.key === 'pause')).toHaveLength(1);
    h.idle(0.1, 'playing');
    expect(h.mixer.holds.size).toBe(0);
    expect(h.mixer.lowpasses.has('pause')).toBe(false);
    // Quit from the pause menu: the low-pass goes with everything else.
    h.idle(0.1, 'paused');
    h.dir.end();
    expect(h.mixer.lowpasses.has('pause')).toBe(false);
    expect(h.mixer.holds.size).toBe(0);
  });

  it('the Edge Warden dips explore −8 dB while it is here', () => {
    const h = playing();
    // No warning stinger here (its own dip would still hold at `leave`): that has its own test.
    h.engine.fileMissing('stg_edge_warning');
    const ex = h.engine.last('mus_explore_sproutvale')!.h;
    h.event({ type: 'edgeWarden', entity: 1 as EntityId, warden: 9 as EntityId, phase: 'appear' });
    expect(ex.lastGain).toBeCloseTo(10 ** (-8 / 20), 6);
    h.event({ type: 'edgeWarden', entity: 1 as EntityId, warden: 9 as EntityId, phase: 'burn' });
    expect(h.engine.played('sfx_boss_edge_burn_charge')).toHaveLength(1);
    h.event({ type: 'edgeWarden', entity: 1 as EntityId, warden: 9 as EntityId, phase: 'leave' });
    expect(ex.lastGain).toBeCloseTo(1, 6);
  });

  it('the Edge Warden appearing plays its warning stinger once', () => {
    const h = playing();
    h.event({ type: 'edgeWarden', entity: 1 as EntityId, warden: 9 as EntityId, phase: 'appear' });
    expect(h.engine.played('stg_edge_warning')).toHaveLength(1);
    h.event({ type: 'edgeWarden', entity: 1 as EntityId, warden: 9 as EntityId, phase: 'burn' });
    expect(h.engine.played('stg_edge_warning')).toHaveLength(1);
  });

  it('logs every transition with { from, to, reason } and its ctx time (§9 ?audiolog=1)', () => {
    const h = playing();
    const l = h.logs.find((x) => x.what === 'menu→explore')!;
    expect(l.data).toMatchObject({ from: 'menu', to: 'explore', reason: 'play' });
    expect(typeof l.data!.at).toBe('number');
    expect(near(h.dir.state === 'explore' ? 1 : 0, 1)).toBe(true);
    h.frameOpts.region = 'town';
    h.run(6);
    h.world.target();
    h.run(1);
    const all = h.logs.filter((x) => x.what.includes('→'));
    expect(all.length).toBeGreaterThanOrEqual(4);
    for (const x of all) {
      const [from, to] = x.what.split('→');
      expect(x.data, x.what).toMatchObject({ from, to, reason: expect.any(String) });
    }
    // The region change names the track it leaves without shadowing `from`.
    expect(all.find((x) => x.data?.reason === 'region')!.data).toMatchObject({ from: 'explore', fromTrack: 'mus_explore_sproutvale', track: 'mus_town_bellmere' });
  });
});

describe('streamed music (a low-memory device)', () => {
  it('streams every track: transitions are now with 1.5 s equal-power crossfades, a generated theme beats the legacy loop', () => {
    const h = harness();
    h.engine.streamMusic = true;
    h.dir.title();
    h.idle(0.2, 'title');
    expect(h.engine.streams.map((s) => s.id)).toEqual(['mus_title']);
    const t0 = h.clock.t;
    h.run(frame);
    const title = h.engine.streams[0].h;
    const ex = h.engine.streams.find((s) => s.id === 'mus_explore_sproutvale')!;
    // From silence on the director's curve, not the engine's linear fade.
    expect(ex.o.fadeIn).toBeUndefined();
    expect(ex.o.gain).toBe(0);
    h.run(T.gridless + 0.1);
    expect(title.stopped?.fade).toBe(0.05);
    expect(title.stopped!.t - t0).toBeGreaterThanOrEqual(T.gridless);
    expect(title.lastGain).toBeCloseTo(0, 6);
    expect(ex.h.lastGain).toBeCloseTo(1, 6);
    for (let i = 0; i < 6; i++) expect(title.gains[i].g ** 2 + ex.h.gains[i].g ** 2, `step ${i}`).toBeCloseTo(1, 6);
    expect(h.engine.played('mus_explore_sproutvale')).toHaveLength(0);
    h.world.target();
    h.run(frame);
    const combat = h.engine.streams.find((s) => s.id === 'mus_combat')!;
    expect(combat.o.gain).toBe(0);
    h.run(T.gridless + 0.1);
    expect(combat.h.lastGain).toBeCloseTo(1, 6);
    expect(ex.h.lastGain).toBeCloseTo(0, 6);
    expect(ex.h.stopped).toBeNull();
    h.engine.fileArrives('mus_boss_tyrant');
    h.world.add({ ...bossEntity(50, 'glowie', 'fight') });
    h.run(2 * frame);
    expect(h.state()).toBe('boss_p1');
    expect(h.engine.streams.find((s) => s.id === 'mus_boss_tyrant')).toBeDefined();
    expect(h.engine.played('musicBattle')).toHaveLength(0);
  });
});

describe('the world sounds of music-owned moments', () => {
  it('sleep and wake (or the hurt break), and a lockdown door sealing', () => {
    const h = playing();
    h.event({ type: 'dreamStart', entity: 1 as EntityId, shrine: 's' });
    expect(h.engine.played('sfx_sleep')).toHaveLength(1);
    h.event({ type: 'dreamEnd', entity: 1 as EntityId, reason: 'lucidity', shrine: 's' });
    expect(h.engine.played('sfx_wake')).toHaveLength(1);
    h.event({ type: 'dreamEnd', entity: 1 as EntityId, reason: 'hurt', shrine: 's' });
    expect(h.engine.played('sfx_dream_break')).toHaveLength(1);
    h.event({ type: 'dreamStart', entity: 2 as EntityId, shrine: 's' });
    expect(h.engine.played('sfx_sleep')).toHaveLength(1);
    h.dungeon({ type: 'encounterStarted', encounterId: 'e', enemies: [], lockdownDoorId: 'd1' });
    expect(h.engine.played('sfx_door_seal')).toHaveLength(1);
  });
});
