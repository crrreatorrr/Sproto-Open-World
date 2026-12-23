import type { AudioMode, Vec3Like } from '../audio/api';
import type { AudioManager } from '../audio/AudioManager';
import type { CellData } from '../content/world/format';
import { regionAt } from '../content/world/regions';
import type { HitFx, SparkStyle } from '../render/fx/HitFx';
import { loadPlaceholders, placeholders } from '../render/placeholderLoader';
import type { ImpactFx } from '../render/fx/ImpactFx';
import type { MomentFx } from '../render/fx/MomentFx';
import { deviceQuality } from '../render/autoQuality';
import { applyQuality } from '../render/quality';
import type { Renderer } from '../render/Renderer';
import { BodyGlow } from '../render/views/BodyGlow';
import type { PlayerView } from '../render/views/PlayerView';
import type { WorldViews } from '../render/views/WorldViews';
import type { Entity, EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import type { ReadonlySimView } from '../sim/view';
import { ScreenFades } from '../ui/ScreenFades';
import { motionScale, type Settings } from '../ui/settings';
import type { AppState } from './App';

export interface PolishDeps {
  /** The UI layer the full-screen fades go in. */
  host: HTMLElement;
  audio: AudioManager;
  fx: HitFx;
  world: WorldViews;
  renderer: Renderer;
  /** The ground's height at a point, once its cell has loaded. */
  ground(x: number, z: number): number | null;
  /** The streamed world: it has zones, and shrines to wake at. */
  streamed: boolean;
  /** What is being played, for sound. */
  mode: AudioMode;
  /** The streamed world's loaded cells (sound emitters); null elsewhere. */
  cells: ((cx: number, cz: number) => CellData | null) | null;
}

/**
 * The presentation layer over the game's feedback (M6): impact and status visuals, the moments of
 * light, hit reactions, the death and rest screens and the settings that scale them. App hands it
 * each sim event and each frame, and it hands both on to the sound (audio/AudioManager.ts: music,
 * beds, footsteps and every event's sound, docs/audio/SOUND_ARCHITECTURE.md). It only ever reads
 * the sim.
 */
export class Polish {
  readonly screens: ScreenFades;
  /** The impacts and the moments of light: their code comes with the deferred views, just after Play. */
  private impact: ImpactFx | null = null;
  private moments: MomentFx | null = null;
  private player: PlayerView | null = null;
  /** The camera's pose, handed to the sound each frame (the listener). */
  private readonly camera = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };

  constructor(private readonly d: PolishDeps) {
    this.screens = new ScreenFades(d.host);
    d.world.whenLate((m) => {
      this.impact = new m.ImpactFx(d.fx, d.world.spells);
      this.moments = new m.MomentFx(d.fx);
      d.fx.root.add(this.impact.root, this.moments.root);
    });
    d.world.onThaw = (p) => this.impact?.shatter(p, 12);
    // The expansion's placeholder sounds come from the placeholder chunk, which the audio can't import.
    d.audio.expansionSound = (id) => placeholders()?.playExpansionSound(d.audio, id) ?? false;
  }

  /** Apply the player's settings (at boot, and on every change). */
  apply(s: Settings): void {
    const { audio, fx, renderer } = this.d;
    applyQuality(renderer, fx, deviceQuality(s.quality));
    const flash = motionScale(s.flash);
    fx.flashScale = flash;
    BodyGlow.flashScale = flash;
    audio.applySettings(s);
  }

  /** A play session started with this player on screen. */
  begin(player: PlayerView): void {
    this.player = player;
    this.d.world.playerBody = player.root;
  }

  /** Back to the title. */
  end(): void {
    this.player = null;
    this.d.world.playerBody = null;
    this.screens.clear();
    this.impact?.clear();
    this.moments?.clear();
  }

  /**
   * Play a Pacha expansion effect by id (content/expansionAssets.ts kind V) at `p` (feet height). It
   * comes from the deferred placeholder chunk (render/placeholderLoader.ts): until that has loaded the
   * effect is skipped (false), and this asks for it. False too for an id that is not an effect.
   */
  playExpansionFx(id: string, p: { x: number; y: number; z: number }, scale = 1): boolean {
    const m = placeholders();
    if (!m) void loadPlaceholders().catch(() => {});
    return m?.expansionFx(this.d.fx).play(id, p, scale) ?? false;
  }

  /** The death screen is up (QA). */
  get deathShown(): boolean {
    return this.screens.deathShown;
  }

  /** Every sim event, on the tick it happened. */
  event(view: ReadonlySimView, e: SimEvent, me: EntityId | null): void {
    this.d.audio.event(view, e, me);
    const player = this.player;
    switch (e.type) {
      case 'hit':
        if (e.target === me) player?.flinch(view.get(e.attacker)?.tf.pos ?? e.pos, e.heavy);
        return;
      case 'block':
        this.impact?.guard(e.pos, e.guardBreak);
        if (e.target === me) player?.guardRecoil(view.get(e.attacker)?.tf.pos ?? e.pos, e.guardBreak);
        return;
      case 'parry':
        this.impact?.parry(e.pos);
        return;
      case 'stagger':
        this.d.world.event(view, e);
        if (e.entity === me) player?.reel();
        return;
      case 'frozen': {
        const at = this.d.world.get(e.entity)?.root.position;
        if (at) this.impact?.shatter({ x: at.x, y: at.y + 1, z: at.z }, 10);
        return;
      }
      case 'nova':
        this.impact?.shatter({ x: e.pos.x, y: e.pos.y + 0.6, z: e.pos.z }, 16);
        return;
      case 'spellFx':
        // A Pacha spell: its placeholder effect, sized to the strike (its sound is the audio's).
        this.playExpansionFx(`vfx_spell_${e.fx}`, e.pos, e.radius ?? 1);
        return;
      case 'explode':
        this.burn(e.pos, e.radius * 0.8, e.pos.y - 1);
        return;
      case 'rockLand':
        this.burn(e.pos, e.radius, e.pos.y);
        return;
      case 'bossImpact':
        this.burn(e.pos, 3, e.pos.y);
        return;
      case 'death':
        if (e.entity === me) this.screens.died(this.d.streamed ? 'You will wake at the last shrine you rested at' : '');
        return;
      case 'respawn':
        if (e.entity !== me) return;
        this.screens.woke();
        if (player) this.moments?.heal(player.root);
        return;
      case 'levelUp':
        if (e.entity === me && player) this.moments?.levelUp(player.root);
        return;
      case 'shrineRest':
        if (e.entity !== me) return;
        this.screens.rested();
        if (player) this.moments?.rest(player.root);
        return;
      case 'drink':
        if (e.entity === me && player) this.moments?.heal(player.root);
        return;
      default:
        return;
    }
  }

  /** A burn on the ground under `p`; `fallback` is its height before the cell has loaded. */
  private burn(p: { x: number; z: number }, radius: number, fallback: number): void {
    this.impact?.scorch(p.x, this.d.ground(p.x, p.z) ?? fallback, p.z, radius);
  }

  /** A hit landed, in the spark style App chose. `soft`: damage that ticks, too often to dress up. */
  hit(e: Extract<SimEvent, { type: 'hit' }>, spark: SparkStyle, soft: boolean): void {
    if (!soft) this.impact?.hit(e.pos, spark, e.heavy, e.crit);
  }

  /** Once per frame of play, after the world has been drawn into place. */
  frame(view: ReadonlySimView, p: Readonly<Entity>, dt: number, isolated = false): void {
    this.impact?.update(dt);
    this.moments?.update(dt);
    // The camera's world matrix holds its pose: position, then -Z forward and +Y up.
    const m = this.d.renderer.camera.matrixWorld.elements;
    const c = this.camera;
    set(c.pos, m[12], m[13], m[14]);
    set(c.fwd, -m[8], -m[9], -m[10]);
    set(c.up, m[4], m[5], m[6]);
    const { x, z } = p.tf.pos;
    this.d.audio.frame({
      view, me: p.id, player: p, playerView: this.player, dt, mode: isolated ? 'dungeon' : this.d.mode, camera: c,
      cells: isolated ? null : this.d.cells, region: !isolated && this.d.streamed ? regionAt(x, z).id : null,
      ground: isolated ? () => 0 : this.d.ground,
    });
  }

  /** Every rendered frame, in every app state: the sound's mix follows it (menus duck it). */
  mix(state: AppState): void {
    this.d.audio.mix(state);
  }
}

function set(v: Vec3Like, x: number, y: number, z: number): void {
  v.x = x;
  v.y = y;
  v.z = z;
}
