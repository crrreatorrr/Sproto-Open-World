/**
 * Menu sounds (docs/audio/SOUND_ARCHITECTURE.md §3.13): every `UiSound` kind to its manifest id,
 * all on the ui bus, 2D and never ducked. MenuNav passes 'move', 'tab' or 'adjust' to `onMove`;
 * confirm and back come from its own callbacks; pause open and close from the app state's edges.
 */
import type { AppState } from '../../app/App';
import type { PlayOptions, UiSound } from '../api';

export interface UiCue {
  id: string;
  gain?: number;
}

/** The sound of each menu kind (the generated `ui_*` set). */
export const UI_SOUND: Record<UiSound, UiCue> = {
  move: { id: 'ui_move' },
  tab: { id: 'ui_tab' },
  adjust: { id: 'ui_slider_tick' },
  confirm: { id: 'ui_confirm' },
  back: { id: 'ui_back' },
  error: { id: 'ui_error' },
  pauseOpen: { id: 'ui_menu_open' },
  pauseClose: { id: 'ui_menu_close' },
  menuOpen: { id: 'ui_menu_open' },
  menuClose: { id: 'ui_menu_close' },
  toast: { id: 'ui_toast', gain: 0.7 },
};

/** A confirm this recent (ms) already said "closed": Resume chosen in the pause menu plays no close too. */
const CONFIRM_COVERS = 250;

/**
 * Plays menu sounds, and the pause menu's open and close from the app state: playing → paused
 * opens it, paused → playing closes it.
 */
export class UiSounds {
  private app: AppState | null = null;
  private confirmedAt = -Infinity;

  constructor(private readonly play: (id: string, o?: PlayOptions) => unknown, private readonly clock: () => number = () => performance.now()) {}

  ui(kind: UiSound): void {
    const c = UI_SOUND[kind];
    if (kind === 'confirm') this.confirmedAt = this.clock();
    this.play(c.id, c.gain !== undefined ? { gain: c.gain } : undefined);
  }

  /** Every rendered frame: the app state's pause edges. */
  mix(app: AppState): void {
    const was = this.app;
    this.app = app;
    if (was === 'playing' && app === 'paused') this.ui('pauseOpen');
    else if (was === 'paused' && app === 'playing' && this.clock() - this.confirmedAt > CONFIRM_COVERS) this.ui('pauseClose');
  }

  /** Back at the title: no edge from the last session. */
  end(): void {
    this.app = null;
  }
}
