/**
 * Region and zone beds (docs/audio/SOUND_ARCHITECTURE.md §3.11): one streamed loop per zone on the
 * ambience bus, crossfading over 3 s when the zone changes (after 2 s in the new zone). A bed whose
 * file is still pending (manifest status `planned`, or the engine cannot stream it) falls back to
 * the synth bed of its nearest Sproutvale zone, as before the overhaul. Once its file exists, the
 * manifest entry turns `new` and the file takes over with no code change; the synth then plays only
 * the "life" one-shots over it, at −6 dB, or none for a bed without life (the cave).
 */
import type { SoundEngine, StreamHandle } from '../api';
import type { Ambience, SynthBed } from '../Ambience';
import type { ZoneId } from '../zones';

export interface BedDef {
  /** The streamed bed's manifest id. */
  id: string;
  /** The synth bed that stands in for it while its file is pending. */
  synth: SynthBed;
  /** The synth's life sounds play over the file (at −6 dB). False: the file bed alone (the cave). */
  life: boolean;
}

const bed = (id: string, synth: SynthBed, life = true): BedDef => ({ id, synth, life });

/** The bed of every zone (AW §1a, §1b). */
export const BEDS: Record<ZoneId, BedDef> = {
  village: bed('amb_valley_village', 'village'),
  orchard: bed('amb_valley_orchard', 'orchard'),
  meadow: bed('amb_valley_meadow', 'meadow'),
  hill: bed('amb_valley_hill', 'hill'),
  millrun: bed('amb_valley_millrun', 'millrun'),
  thornwood: bed('amb_valley_thornwood', 'thornwood'),
  quarry: bed('amb_valley_quarry', 'quarry'),
  town: bed('amb_town_bellmere', 'village'),
  harbour: bed('amb_town_bellmere', 'millrun'),
  maple: bed('amb_maple_garden', 'orchard'),
  willowrun: bed('amb_willowrun_river', 'millrun'),
  frost: bed('amb_frost_wind', 'hill'),
  veilfalls: bed('amb_veilfalls_falls', 'millrun'),
  cave: bed('amb_cave_rootdeep', 'cave', false),
  pacha_glade: bed('amb_pacha', 'orchard'),
  pacha_heartwood: bed('amb_pacha', 'orchard'),
  pacha_embers: bed('amb_pacha', 'quarry'),
  pacha_mire: bed('amb_pacha', 'millrun'),
  pacha_storm: bed('amb_pacha', 'hill'),
  pacha_library: bed('amb_pacha', 'thornwood'),
  dungeon: bed('amb_dungeon', 'cave', false),
  yard: bed('amb_valley_meadow', 'meadow'),
};

/** The dream's own bed, over the region's when it exists; until then the region's bed at −4 dB. */
export const DREAM_BED = 'amb_dream';
/** A dungeon with no bed file of its own yet uses the Rootdeep's. */
const DUNGEON_STANDIN = 'amb_cave_rootdeep';
/** The title's bed: Sproutvale's village, under the title music. */
export const TITLE_ZONE: ZoneId = 'village';

/** Seconds in a new zone before its bed takes over, and the crossfade. */
export const HYSTERESIS = 2;
export const XFADE = 3;
/** The file bed's seam crossfade (two media elements, §3.5). */
const SEAM = 2;
/** Life sounds over a file bed: −6 dB. */
export const LIFE_OVER_FILE = 0.5;
/** The dream's region bed: −4 dB. */
export const DREAM_GAIN = 0.63;

/** The engine has a file for this id (its manifest entry is not pending). */
export function hasFile(engine: SoundEngine, id: string): boolean {
  const d = engine.def(id);
  return !!d && (d.status === 'new' || d.status === 'generated' || d.status === 'existing');
}

/** The bed file to stream for a zone (dreaming or not), or null when none exists yet. */
export function bedFile(engine: SoundEngine, zone: ZoneId, dreaming: boolean): string | null {
  if (dreaming && hasFile(engine, DREAM_BED)) return DREAM_BED;
  const id = BEDS[zone].id;
  if (hasFile(engine, id)) return id;
  if (zone === 'dungeon' && hasFile(engine, DUNGEON_STANDIN)) return DUNGEON_STANDIN;
  return null;
}

/**
 * Plays the zone's bed: a streamed file where one exists, with the synth's life over it, else the
 * synth bed. `update` runs each frame; `stop` fades it out (back to the title, or quit).
 */
export class Beds {
  /** The zone whose bed is playing, and the one waiting out its hysteresis. */
  private zone: ZoneId | null = null;
  private pending: ZoneId | null = null;
  private pendingFor = 0;
  private dreaming = false;
  private stream: StreamHandle | null = null;
  private streamId: string | null = null;
  private gain = 1;

  constructor(private readonly engine: SoundEngine, private readonly synth: Ambience) {}

  /** The zone whose bed plays now (null before the first update). */
  get current(): ZoneId | null {
    return this.zone;
  }

  /** The file bed streaming now, if any. */
  get file(): string | null {
    return this.stream?.alive ? this.streamId : null;
  }

  /**
   * One frame: the player is in `zone` (dreaming or not). `gain` is the file bed's level (title,
   * dream); the synth's level is the plugin's to set. `immediate` skips the hysteresis (the first
   * frame, a teleport).
   */
  update(zone: ZoneId, dreaming: boolean, dt: number, gain: number, immediate = false): void {
    if (this.zone === null || (immediate && (zone !== this.zone || dreaming !== this.dreaming))) {
      this.pending = null;
      this.enter(zone, dreaming);
    } else if (zone !== this.zone) {
      if (zone !== this.pending) {
        this.pending = zone;
        this.pendingFor = 0;
      }
      this.pendingFor += dt;
      if (this.pendingFor >= HYSTERESIS) {
        this.pending = null;
        this.enter(zone, dreaming);
      }
    } else {
      this.pending = null;
      if (dreaming !== this.dreaming) this.enter(zone, dreaming);
    }
    // A stream that died (a load error) hands back to the synth.
    if (this.stream && !this.stream.alive) {
      this.stream = null;
      this.streamId = null;
      this.synth.setFileBed(false, 1);
    }
    const g = gain * (this.dreaming && this.streamId !== DREAM_BED ? DREAM_GAIN : 1);
    if (this.stream && g !== this.gain) this.stream.setGain(g, 0.5);
    this.gain = g;
  }

  private enter(zone: ZoneId, dreaming: boolean): void {
    this.zone = zone;
    this.dreaming = dreaming;
    const def = BEDS[zone];
    this.synth.setBed(def.synth);
    const id = bedFile(this.engine, zone, dreaming);
    if (id !== this.streamId) {
      this.stream?.stop(XFADE);
      this.stream = null;
      this.streamId = null;
      if (id) {
        const s = this.engine.stream(id, { gain: this.gain, fadeIn: XFADE, xfade: SEAM });
        if (s) {
          this.stream = s;
          this.streamId = id;
        }
      }
    }
    if (this.stream) this.synth.setFileBed(true, def.life ? LIFE_OVER_FILE : 0);
    else this.synth.setFileBed(false, 1);
  }

  /** Fade the file bed out and forget the zone (the next update starts afresh). */
  stop(fade = 1): void {
    this.stream?.stop(fade);
    this.stream = null;
    this.streamId = null;
    this.zone = null;
    this.pending = null;
    this.synth.setFileBed(false, 1);
  }
}
