import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CellData } from '../../src/content/world/format';
import { REGIONS } from '../../src/content/world/regions';
import type { PlayOptions, SoundDef, SoundEngine, StreamHandle, UiSound, VoiceHandle } from '../../src/audio/api';
import type { Ambience, SynthBed } from '../../src/audio/Ambience';
import { SOUND_DEFS } from '../../src/audio/generated/soundTable';
import { BEDS, Beds, HYSTERESIS, LIFE_OVER_FILE } from '../../src/audio/world/beds';
import { cluster, Emitters, EMITTERS, KEEP, MAX_EMITTERS, selectEmitters, type Candidate } from '../../src/audio/world/emitters';
import { Footsteps, hoofGait } from '../../src/audio/world/footsteps';
import { landSound } from '../../src/audio/world/locomotion';
import { objectSound, rpgEventCues, type RpgContext } from '../../src/audio/world/rpg';
import { FOOTSTEP_ID, surfaceAt } from '../../src/audio/world/surfaces';
import { UI_SOUND, UiSounds } from '../../src/audio/world/ui';
import { audioZone, PACHA_LANDS, ZONE_SURFACE, zoneAt, zoneSurface, type ZoneId } from '../../src/audio/zones';
import { PACHA_PLACES } from '../../src/content/packs/pacha/region';
import { Animator } from '../../src/render/anim/Animator';
import { contactsCrossed, FOOT_CONTACTS, footContacts } from '../../src/render/anim/footContacts';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { ReadonlySimView } from '../../src/sim/view';
import { MenuNav, type NavKind, type Screen } from '../../src/ui/MenuNav';

const TABLE = new Set(SOUND_DEFS.map((d) => d.id));

// ---------------------------------------------------------------- fakes
interface Played { id: string; o?: PlayOptions }

function deadVoice(id: string): VoiceHandle {
  return { id, alive: true, startedAt: 0, position: () => 0, stop() {}, setGain() {}, setRate() {}, setPosition() {}, onEnded() {} };
}

/** A fake engine over a few defs: it records plays and streams. */
function fakeEngine(defs: Record<string, SoundDef['status']>) {
  const played: Played[] = [];
  const streams: { id: string; stopped: boolean }[] = [];
  const engine = {
    def: (id: string) => (defs[id] ? ({ id, status: defs[id] } as SoundDef) : undefined),
    play: (id: string, o?: PlayOptions) => {
      played.push({ id, o });
      return deadVoice(id);
    },
    stream: (id: string): StreamHandle => {
      const s = { id, stopped: false };
      streams.push(s);
      return { id, get alive() { return !s.stopped; }, setGain() {}, stop() { s.stopped = true; } };
    },
  } as unknown as SoundEngine;
  return { engine, played, streams };
}

/** A synth stand-in that records the bed and the file-bed layers. */
function fakeSynth() {
  const s = { bed: null as SynthBed | null, file: false, life: 1 };
  const synth = {
    setBed(b: SynthBed) { s.bed = b; },
    setFileBed(on: boolean, life: number) { s.file = on; s.life = life; },
  } as unknown as Ambience;
  return { synth, s };
}

function player(over: Partial<Entity> & { speed?: number; grounded?: boolean; sprinting?: boolean } = {}): Entity {
  const { speed = 5, grounded = true, sprinting = false, ...rest } = over;
  return {
    id: 1, kind: 'player', tf: { pos: { x: 100, y: 10, z: 100 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0 },
    loco: { grounded, sprinting, jumpBuffer: 0, coyote: 0, speed, landedTicks: 10 },
    ...rest,
  } as unknown as Entity;
}

// ---------------------------------------------------------------- zones
describe('zone key', () => {
  it('maps a point in every region, the Rootdeep to the cave and Pacha to its lands', () => {
    const cases: [number, number, ZoneId][] = [
      [260, 80, 'village'], [100, 200, 'orchard'], [250, 240, 'hill'], [400, 200, 'millrun'],
      [150, 300, 'thornwood'], [440, 452, 'quarry'], [240, 150, 'meadow'],
      [760, 232, 'town'], [1110, 96, 'harbour'], [246, 1010, 'maple'], [1100, 950, 'willowrun'],
      [400, 2200, 'frost'], [1200, 2000, 'veilfalls'],
      [4300, 200, 'cave'], [4600, 500, 'cave'],
      [5504, 130, 'pacha_glade'], [5504, 420, 'pacha_heartwood'], [5254, 420, 'pacha_mire'],
      [5754, 420, 'pacha_embers'], [5320, 603, 'pacha_library'], [5644, 644, 'pacha_storm'],
    ];
    for (const [x, z, want] of cases) expect([x, z, zoneAt(x, z)]).toEqual([x, z, want]);
  });

  it('never gives the cave or Pacha a Sproutvale zone (the old fall-through)', () => {
    const valley = new Set(['village', 'orchard', 'hill', 'millrun', 'thornwood', 'quarry', 'meadow']);
    for (const r of REGIONS) {
      if (r.id === 'sproutvale') continue;
      for (let i = 0; i < 25; i++) {
        const x = (r.origin[0] + ((i % 5) + 0.5) * (r.size[0] / 5)) * 64;
        const z = (r.origin[1] + (Math.floor(i / 5) + 0.5) * (r.size[1] / 5)) * 64;
        expect(valley.has(zoneAt(x, z)), `${r.id} at ${x},${z}`).toBe(false);
      }
    }
  });

  it('knows Pacha\'s lands where the Pacha pack puts them', () => {
    for (const l of PACHA_LANDS) {
      const p = PACHA_PLACES.find((x) => x.id === l.place);
      expect(p, l.place).toBeDefined();
      expect([p!.pos[0], p!.pos[2], p!.radius]).toEqual([l.x, l.z, l.radius]);
    }
  });

  it('dungeons and the yard have their own zone', () => {
    expect(audioZone('dungeon', 10, 10)).toBe('dungeon');
    expect(audioZone('yard', 10, 10)).toBe('yard');
    expect(audioZone('sandbox', 10, 10)).toBe('yard');
    expect(audioZone('world', 4300, 200)).toBe('cave');
  });

  it('every zone has a bed and a ground, and every bed id is in the sound table', () => {
    for (const z of Object.keys(ZONE_SURFACE) as ZoneId[]) {
      expect(BEDS[z], z).toBeDefined();
      expect(TABLE.has(BEDS[z].id), BEDS[z].id).toBe(true);
    }
    expect(BEDS.cave.life).toBe(false);
    expect(BEDS.cave.synth).toBe('cave');
    expect(BEDS.pacha_glade.id).toBe('amb_pacha');
  });
});

// ---------------------------------------------------------------- surfaces
describe('surface', () => {
  it('follows the zone, with snow above the Frostspine meadows and cave underground', () => {
    expect(zoneSurface('meadow', 10)).toBe('grass');
    expect(zoneSurface('quarry', 10)).toBe('stone');
    expect(zoneSurface('village', 10)).toBe('dirt');
    expect(zoneSurface('frost', 120)).toBe('snow');
    expect(zoneSurface('frost', 45)).toBe('grass');
    expect(zoneSurface('cave', 0)).toBe('cave');
    expect(zoneSurface('dungeon', 0)).toBe('cave');
  });

  it('is wood on a bridge deck and not beside or under it', () => {
    const cell: CellData = { cx: 1, cz: 1, props: { town_bridge: [96, 5, 96, 0, 1] } };
    const cells = (cx: number, cz: number) => (cx === 1 && cz === 1 ? cell : null);
    expect(surfaceAt('town', { x: 100, y: 6, z: 96 }, cells)).toBe('wood');
    expect(surfaceAt('town', { x: 100, y: 3, z: 96 }, cells)).toBe('stone');
    expect(surfaceAt('town', { x: 96, y: 6, z: 110 }, cells)).toBe('stone');
    // Turned 90°: the deck now runs along z.
    cell.props.town_bridge[3] = Math.PI / 2;
    expect(surfaceAt('town', { x: 96, y: 6, z: 103 }, cells)).toBe('wood');
    expect(surfaceAt('town', { x: 103, y: 6, z: 96 }, cells)).toBe('stone');
  });

  it('has a generated footstep set for every surface', () => {
    for (const id of Object.values(FOOTSTEP_ID)) expect(TABLE.has(id), id).toBe(true);
    expect(FOOTSTEP_ID.sand).toBe('sfx_fs_dirt');
    expect(FOOTSTEP_ID.cave).toBe('sfx_fs_cave');
  });
});

// ---------------------------------------------------------------- UI
describe('menu sounds', () => {
  it('maps every UiSound kind to a ui_* id in the table', () => {
    for (const [kind, c] of Object.entries(UI_SOUND)) {
      expect(c.id.startsWith('ui_'), kind).toBe(true);
      expect(TABLE.has(c.id), c.id).toBe(true);
    }
    expect(UI_SOUND.move.id).toBe('ui_move');
    expect(UI_SOUND.tab.id).toBe('ui_tab');
    expect(UI_SOUND.adjust.id).toBe('ui_slider_tick');
  });

  it('MenuNav passes move, tab and adjust to onMove', () => {
    const g = globalThis as { window?: unknown };
    const had = 'window' in g;
    const prev = g.window;
    g.window = { addEventListener() {} };
    try {
      const item = () => ({ classList: { add() {}, remove() {} }, focus() {}, scrollIntoView() {}, click() {}, dataset: {} });
      const items = [item(), item(), item()];
      const screen = {
        el: { classList: { add() {}, remove() {} }, querySelectorAll: () => items },
        onTab() {},
        onAdjust() {},
      } as unknown as Screen;
      const nav = new MenuNav({} as never);
      const kinds: NavKind[] = [];
      nav.onMove = (k) => kinds.push(k);
      nav.push(screen);
      nav.dir('down');
      nav.tab(1);
      nav.dir('right');
      expect(kinds).toEqual(['move', 'tab', 'adjust']);
      // The kinds play their own sounds.
      const played: string[] = [];
      const ui = new UiSounds((id) => played.push(id));
      for (const k of kinds) ui.ui(k as UiSound);
      expect(played).toEqual(['ui_move', 'ui_tab', 'ui_slider_tick']);
    } finally {
      if (had) g.window = prev;
      else delete g.window;
    }
  });

  it('plays the pause menu opening and closing from the app state', () => {
    const played: string[] = [];
    let now = 0;
    const ui = new UiSounds((id) => played.push(id), () => now);
    ui.mix('title');
    ui.mix('playing');
    ui.mix('paused');
    ui.mix('paused');
    now = 1000;
    ui.mix('playing');
    expect(played).toEqual(['ui_menu_open', 'ui_menu_close']);
    // Resume chosen with confirm: the confirm is the close.
    played.length = 0;
    ui.mix('paused');
    now = 2000;
    ui.ui('confirm');
    now = 2050;
    ui.mix('playing');
    expect(played).toEqual(['ui_menu_open', 'ui_confirm']);
  });
});

// ---------------------------------------------------------------- beds
describe('beds', () => {
  it('fall back to the synth bed while their file is pending', () => {
    const { engine, streams } = fakeEngine({ amb_valley_meadow: 'planned', amb_cave_rootdeep: 'planned' });
    const { synth, s } = fakeSynth();
    const beds = new Beds(engine, synth);
    beds.update('meadow', false, 0.016, 1);
    expect(streams).toHaveLength(0);
    expect(s.bed).toBe('meadow');
    expect(s.file).toBe(false);
    beds.update('cave', false, 0.016, 1, true);
    expect(streams).toHaveLength(0);
    expect(s.bed).toBe('cave');
  });

  it('stream the file once it exists, with the life layer at −6 dB, or none in the cave', () => {
    const { engine, streams } = fakeEngine({ amb_valley_meadow: 'new', amb_cave_rootdeep: 'new' });
    const { synth, s } = fakeSynth();
    const beds = new Beds(engine, synth);
    beds.update('meadow', false, 0.016, 1);
    expect(streams.map((x) => x.id)).toEqual(['amb_valley_meadow']);
    expect(s).toMatchObject({ bed: 'meadow', file: true, life: LIFE_OVER_FILE });
    beds.update('cave', false, 0.016, 1, true);
    expect(streams[0].stopped).toBe(true);
    expect(streams.map((x) => x.id)).toEqual(['amb_valley_meadow', 'amb_cave_rootdeep']);
    expect(s).toMatchObject({ bed: 'cave', file: true, life: 0 });
  });

  it('change zone only after the hysteresis', () => {
    const { engine } = fakeEngine({});
    const { synth, s } = fakeSynth();
    const beds = new Beds(engine, synth);
    beds.update('meadow', false, 0.1, 1);
    for (let t = 0; t < HYSTERESIS - 0.2; t += 0.1) beds.update('hill', false, 0.1, 1);
    // Back for a moment: the wait starts over.
    beds.update('meadow', false, 0.1, 1);
    beds.update('hill', false, 0.1, 1);
    expect(s.bed).toBe('meadow');
    for (let t = 0; t < HYSTERESIS + 0.1; t += 0.1) beds.update('hill', false, 0.1, 1);
    expect(beds.current).toBe('hill');
    expect(s.bed).toBe('hill');
  });

  it('use the dream bed while dreaming once it exists', () => {
    const { engine, streams } = fakeEngine({ amb_valley_meadow: 'new', amb_dream: 'new' });
    const { synth } = fakeSynth();
    const beds = new Beds(engine, synth);
    beds.update('meadow', false, 0.016, 1);
    beds.update('meadow', true, 0.016, 1);
    expect(streams.map((x) => x.id)).toEqual(['amb_valley_meadow', 'amb_dream']);
    expect(beds.file).toBe('amb_dream');
  });
});

// ---------------------------------------------------------------- footsteps
describe('footsteps', () => {
  it('a contact crossing fires once per contact, wrapping round the loop', () => {
    expect(contactsCrossed([0.25, 0.7], 0.2, 0.3)).toBe(1);
    expect(contactsCrossed([0.25, 0.7], 0.25, 0.3)).toBe(0);
    expect(contactsCrossed([0.25, 0.7], 0.9, 0.3)).toBe(1);
    expect(contactsCrossed([0.25, 0.7], 0.6, 0.3)).toBe(2);
    expect(contactsCrossed([0.25, 0.7], 0.3, 0.3)).toBe(0);
    expect(footContacts('run', 'player_soldier')).not.toEqual(footContacts('run'));
    expect(footContacts('run', 'nobody')).toEqual(FOOT_CONTACTS.run);
    expect(footContacts('idle')).toEqual([]);
  });

  it('steps on each contact of the run loop, two per cycle', () => {
    const played: Played[] = [];
    const f = new Footsteps((id, o) => played.push({ id, o }), () => true);
    const p = player({ speed: 5 });
    let n = 0;
    for (let i = 0; i <= 200; i++) n += f.frame(p, { phase: { clip: 'run', phase: (i / 100) % 1, rate: 1 } }, 'grass', 0.016, null);
    expect(n).toBe(4);
    expect(played.every((x) => x.id === 'sfx_fs_grass')).toBe(true);
    expect(played[0].o?.gain).toBe(0.8);
  });

  it('falls back to the stride without an animator, and is silent while airborne or swinging', () => {
    const f = new Footsteps(() => {}, () => true);
    let n = 0;
    for (let i = 0; i < 60; i++) n += f.frame(player({ speed: 3.8 }), { phase: null }, 'stone', 1 / 60, null);
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(3);
    let quiet = 0;
    for (let i = 0; i < 60; i++) quiet += f.frame(player({ grounded: false }), { phase: null }, 'stone', 1 / 60, null);
    for (let i = 0; i < 60; i++) quiet += f.frame(player({ combat: { action: { kind: 'attack' } } } as never), { phase: null }, 'stone', 1 / 60, null);
    expect(quiet).toBe(0);
  });

  it('no human steps while riding: the hooves play by the bull\'s gait', () => {
    const played: Played[] = [];
    const f = new Footsteps((id, o) => played.push({ id, o }), () => false);
    const rider = player({ speed: 5, riding: { mount: 2, state: 'riding', dir: { x: 0, z: 0 }, gallop: false, holdSpent: false } } as never);
    const count = (speed: number) => {
      let n = 0;
      for (let i = 0; i < 600; i++) n += f.frame(rider, { phase: { clip: 'run', phase: (i / 50) % 1, rate: 1 } }, 'dirt', 1 / 60, speed);
      return n;
    };
    // 10 s at each gait: beats per second = speed / (cycle / beats).
    expect(count(2)).toBeCloseTo((2 / (1.6 / 4)) * 10, -1);
    expect(count(5)).toBeCloseTo((5 / (2.4 / 2)) * 10, -1);
    expect(count(12)).toBeCloseTo((12 / (3.6 / 3)) * 10, -1);
    // The hooves' files are pending: a slowed footfall on the same ground stands in.
    expect(played.every((x) => x.id === 'sfx_fs_dirt' && x.o?.rate === 0.62)).toBe(true);
    expect(hoofGait(2).gait).toBe('walk');
    expect(hoofGait(5).gait).toBe('trot');
    expect(hoofGait(12).gait).toBe('gallop');
    // Mounting: no step at all.
    const mounting = player({ riding: { mount: 2, state: 'mounting', dir: { x: 0, z: 0 }, gallop: false, holdSpent: false } } as never);
    expect(f.frame(mounting, { phase: { clip: 'run', phase: 0.3, rate: 1 } }, 'dirt', 1, 6)).toBe(0);
  });

  it('lands light or heavy by fall speed', () => {
    expect(landSound(2)).toBeNull();
    expect(landSound(5)).toBe('sfx_player_land_light');
    expect(landSound(14)).toBe('sfx_player_land_heavy');
  });

  it('Animator.locomotionPhase follows the run loop', () => {
    const root = new THREE.Object3D();
    root.add(Object.assign(new THREE.Object3D(), { name: 'hips' }));
    const track = new THREE.VectorKeyframeTrack('hips.position', [0, 1], [0, 0, 0, 0, 1, 0]);
    const anim = new Animator(root, [new THREE.AnimationClip('run', 1, [track]), new THREE.AnimationClip('idle', 1, [track])]);
    anim.locomotion({ grounded: true, speed: 5.2, sprinting: false });
    anim.update(0.25);
    const ph = anim.locomotionPhase();
    expect(ph?.clip).toBe('run');
    expect(ph?.phase).toBeCloseTo(0.25, 2);
    anim.locomotion({ grounded: true, speed: 0, sprinting: false });
    expect(anim.locomotionPhase()).toBeNull();
  });
});

// ---------------------------------------------------------------- emitters
describe('emitters', () => {
  const fall = EMITTERS.wf_fall_tall;
  const fountain = EMITTERS.fountain;
  const c = (key: string, def: Candidate['def'], x: number, z: number): Candidate => ({ key, def, x, y: 0, z });

  it('merge same-key candidates within the cluster distance', () => {
    const out = cluster([c('wf_fall_tall', fall, 0, 0), c('wf_fall_tall', fall, 10, 0), c('wf_fall_tall', fall, 200, 0), c('fountain', fountain, 5, 0)]);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ key: 'wf_fall_tall', x: 5, z: 0 });
  });

  it('keep the nearest 8 in reach, and hold one playing a little past its reach', () => {
    const many = Array.from({ length: 12 }, (_, i) => c('fountain', fountain, i * 2, 0));
    const picked = selectEmitters(many, { x: 0, y: 0, z: 0 }, () => false);
    expect(picked).toHaveLength(MAX_EMITTERS);
    expect(picked.map((p) => p.x)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
    const edge = [c('fountain', fountain, fountain.max * 1.05, 0)];
    expect(selectEmitters(edge, { x: 0, y: 0, z: 0 }, () => false)).toHaveLength(0);
    expect(selectEmitters(edge, { x: 0, y: 0, z: 0 }, () => true)).toHaveLength(1);
    const far = [c('fountain', fountain, fountain.max * (KEEP + 0.05), 0)];
    expect(selectEmitters(far, { x: 0, y: 0, z: 0 }, () => true)).toHaveLength(0);
  });

  it('start, keep and fade emitters as the listener moves; a pending one stays silent', () => {
    const plays: string[] = [];
    const stopped: string[] = [];
    const voice = (id: string): VoiceHandle => ({ ...deadVoice(id), stop: () => { stopped.push(id); } });
    const em = new Emitters((id) => {
      plays.push(id);
      return voice(id);
    }, (id) => id !== 'amb_em_waterfall');
    const cell: CellData = { cx: 0, cz: 0, props: { fountain: [10, 0, 10, 0, 1], wf_fall_tall: [20, 0, 20, 0, 1] } };
    const view = { world: { flags: {} }, entities: [] } as unknown as ReadonlySimView;
    const cells = (cx: number, cz: number) => (cx === 0 && cz === 0 ? cell : null);
    em.frame(1, { x: 10, y: 0, z: 12 }, cells, view);
    expect(plays).toEqual(['amb_em_fountain']);
    em.frame(1, { x: 10, y: 0, z: 14 }, cells, view);
    expect(plays).toEqual(['amb_em_fountain']);
    em.frame(1, { x: 400, y: 0, z: 400 }, cells, view);
    expect(stopped).toEqual(['amb_em_fountain']);
    expect(em.active).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- RPG events
describe('world events', () => {
  const view = {
    events: [] as SimEvent[],
    locate: () => null,
  } as unknown as ReadonlySimView;
  const ctx: RpgContext = { me: 1, view, at: { x: 0, y: 0, z: 0 } };
  const ids = (e: SimEvent, c: RpgContext = ctx) => rpgEventCues(e, c).map((x) => x.id);

  it('give each world-owned event its own sound, and none for another player\'s', () => {
    expect(ids({ type: 'pickup', entity: 1, kind: 'sprouts', amount: 3 })).toEqual(['sfx_pickup_sprouts']);
    expect(ids({ type: 'pickup', entity: 1, kind: 'item', item: 'x', amount: 1 })).toEqual([]);
    expect(ids({ type: 'interact', entity: 1, object: 'c1', kind: 'chest' })).toEqual(['sfx_chest_open']);
    expect(ids({ type: 'interact', entity: 1, object: 's1', kind: 'shrine' })).toEqual(['sfx_shrine_activate']);
    expect(ids({ type: 'interact', entity: 1, object: 'mill_lever', kind: 'object' })).toEqual(['sfx_lever_pull']);
    expect(ids({ type: 'bought', entity: 1, merchant: 'm', item: 'i', price: 3 })).toEqual(['ui_shop_buy']);
    expect(ids({ type: 'refused', entity: 1, action: 'buy', reason: 'poor' })).toEqual(['ui_error']);
    expect(ids({ type: 'portalTravel', entity: 1, portal: 'pacha_dreamgate', to: 'pacha' })).toEqual(['sfx_dreamgate']);
    expect(ids({ type: 'travel', entity: 1, x: 0, z: 0 })).toEqual(['sfx_fast_travel']);
    expect(ids({ type: 'pickup', entity: 2, kind: 'sprouts', amount: 3 })).toEqual([]);
    expect(objectSound('frost_tome')).toBe('sfx_tome_open');
    expect(objectSound('watchtower_beacon')).toBe('sfx_beacon_ignite');
  });

  it('play currency only when no sprouts were picked up the same tick', () => {
    const e: SimEvent = { type: 'currency', entity: 1, amount: 5, total: 10 };
    expect(ids(e)).toEqual(['sfx_currency_gain']);
    const v2 = { events: [{ type: 'pickup', entity: 1, kind: 'sprouts', amount: 5 }], locate: () => null } as unknown as ReadonlySimView;
    expect(ids(e, { ...ctx, view: v2 })).toEqual([]);
  });

  it('every id the world plays is in the sound table', () => {
    const events: SimEvent[] = [
      { type: 'phoneOpen', entity: 1 }, { type: 'talk', entity: 1, npc: 'n', node: 'a' }, { type: 'notice', entity: 1, text: 't' },
      { type: 'questStarted', entity: 1, quest: 'q' }, { type: 'equip', entity: 1, item: 'i', slot: 'staff' },
      { type: 'jetPart', entity: 1, item: 'i', count: 1 }, { type: 'perk', entity: 1, perk: 'p' },
      { type: 'masteryRank', entity: 1, rank: 1, points: 1 }, { type: 'skillsReset', entity: 1, refunded: 1, cost: 1 },
      { type: 'itemGained', entity: 1, item: 'i', count: 1 }, { type: 'shrineRest', entity: 1, shrine: 's' },
      { type: 'gateOpened', gate: 'g' }, { type: 'spellLearned', entity: 1, spell: 's' },
      { type: 'skillPoints', entity: 1, amount: 1, total: 1 },
    ];
    for (const e of events) for (const id of ids(e)) expect(TABLE.has(id), `${e.type}: ${id}`).toBe(true);
    for (const def of Object.values(EMITTERS)) expect(TABLE.has(def.sound), def.sound).toBe(true);
  });
});
