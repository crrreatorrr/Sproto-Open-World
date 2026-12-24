import type { Company } from '../net/presence/room';
import type { QualityChoice } from '../render/autoQuality';
import type { MotionLevel, Settings } from './settings';

/** One line of the settings screen: what it shows, and what left / right (or A) does to it. */
export interface SettingRow {
  key: keyof Settings;
  label: string;
  /** The value in words. */
  text(s: Readonly<Settings>): string;
  /** How full the row's meter is (0..1), for the ones that have one. */
  meter?(s: Readonly<Settings>): number;
  /** The same scale and granularity as the simulation setting, for direct pointer input. */
  range?: { key: NumberKey; min: number; max: number; step: number };
  /** The settings after one step left or right. `wrap`: A pressed, so a list goes round. */
  step(s: Readonly<Settings>, dir: -1 | 1, wrap: boolean): Settings;
}

type NumberKey = 'mouseSensitivity' | 'padSensitivity' | 'touchSensitivity' | 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambienceVolume' | 'uiVolume' | 'voiceVolume';
type ChoiceKey = 'shake' | 'flash' | 'quality' | 'others';

const sensitivity = (key: NumberKey, label: string): SettingRow => ({
  key,
  label,
  range: { key, min: 0.2, max: 3, step: 0.1 },
  text: (s) => `${s[key].toFixed(1)}×`,
  step: (s, dir) => ({ ...s, [key]: Math.round(Math.min(3, Math.max(0.2, s[key] + dir * 0.1)) * 10) / 10 }),
});

const volume = (key: NumberKey, label: string): SettingRow => ({
  key,
  range: { key, min: 0, max: 1, step: 0.1 },
  label,
  text: (s) => `${Math.round(s[key] * 100)}%`,
  meter: (s) => s[key],
  step: (s, dir) => ({ ...s, [key]: Math.round(Math.min(1, Math.max(0, s[key] + dir * 0.1)) * 10) / 10 }),
});

const toggle = (key: 'invertY' | 'rumble' | 'grass' | 'muted', label: string): SettingRow => ({
  key,
  label,
  text: (s) => (s[key] ? 'On' : 'Off'),
  step: (s) => ({ ...s, [key]: !s[key] }),
});

function choice<T extends MotionLevel | QualityChoice | Company>(key: ChoiceKey, label: string, options: readonly (readonly [T, string])[]): SettingRow {
  const at = (s: Readonly<Settings>) => options.findIndex(([v]) => v === s[key]);
  return {
    key,
    label,
    text: (s) => options[at(s)]?.[1] ?? '',
    step: (s, dir, wrap) => {
      const n = options.length;
      const i = wrap ? (at(s) + dir + n) % n : Math.min(n - 1, Math.max(0, at(s) + dir));
      return { ...s, [key]: options[i][0] };
    },
  };
}

const MOTION = [['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']] as const;

export interface SettingGroup {
  title: string;
  rows: readonly SettingRow[];
  /** A line under the rows, for what their names cannot say. */
  note?: string;
  /** Left out where there are no other players: without a hub visit, or with a hub that has no room for them. */
  others?: true;
}

/** The settings screen, top to bottom. Every row works with up / down and left / right alone. */
export const SETTING_GROUPS: readonly SettingGroup[] = [
  {
    title: 'Look and feel',
    rows: [
      sensitivity('mouseSensitivity', 'Mouse sensitivity'),
      sensitivity('padSensitivity', 'Stick sensitivity'),
      sensitivity('touchSensitivity', 'Touch look speed'),
      toggle('invertY', 'Invert look Y'),
      toggle('rumble', 'Rumble'),
    ],
  },
  {
    title: 'Graphics',
    rows: [choice('quality', 'Graphics quality', [['auto', 'Automatic'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] as const), toggle('grass', 'Grass')],
  },
  {
    title: 'Motion',
    rows: [choice('shake', 'Camera shake', MOTION), choice('flash', 'Screen flashes', MOTION)],
  },
  {
    title: 'Audio',
    // No Voices row: nothing plays on the voice bus yet, so it would be a slider that does nothing.
    // `voiceVolume` is still kept and saved; the row comes back with the first spoken line.
    // Mute sits last, so a stray A on the first row can't silence the game.
    rows: [
      volume('masterVolume', 'Master volume'),
      volume('musicVolume', 'Music'),
      volume('sfxVolume', 'Effects'),
      volume('ambienceVolume', 'Ambience'),
      volume('uiVolume', 'Menu sounds'),
      toggle('muted', 'Mute'),
    ],
  },
  {
    title: 'Online',
    rows: [choice('others', 'Other players', [['everyone', 'Everyone'], ['friends', 'Friends'], ['off', 'Off']] as const)],
    note: 'Friends: you see only your friends, and only they see you.',
    others: true,
  },
];

/** The row for a settings key. */
export const settingRow = (key: string): SettingRow | undefined => SETTING_GROUPS.flatMap((g) => g.rows).find((r) => r.key === key);
