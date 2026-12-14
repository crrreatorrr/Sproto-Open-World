/**
 * The music plugin (docs/audio/SOUND_ARCHITECTURE.md §3.8–3.10, WP2): MusicDirector v2, with boss
 * tension, low health and the stingers. It owns the music-owned events of §3.7 (`bossIntro`,
 * `bossPhase`, `bossDefeated`, `levelUp`, `questComplete`, `dreamStart`, `dreamEnd`, `respawn`,
 * `edgeWarden`, `wave`, `waveClear`, and the dungeon's encounter events).
 */
import type { MusicPlugin, PluginFactory } from '../api';
import { MusicDirector } from './MusicDirector';

export const createMusic: PluginFactory<MusicPlugin> = (rt) => new MusicDirector(rt);
