import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, sanitizeSettings, saveSettings } from '../../src/ui/settings';
import { SETTING_GROUPS, settingRow } from '../../src/ui/settingsRows';

/** The audio settings (docs/audio/SOUND_ARCHITECTURE.md §3.15): menu-sound and voice volumes. */
describe('audio settings', () => {
  const store = new Map<string, string>();
  const g = globalThis as { localStorage?: unknown };
  const had = g.localStorage;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
  afterEach(() => store.clear());
  afterAll(() => {
    g.localStorage = had;
  });

  it('an old sow.settings without uiVolume or voiceVolume loads their defaults', () => {
    store.set(SETTINGS_KEY, JSON.stringify({ masterVolume: 0.5, musicVolume: 0.3, sfxVolume: 0.9, ambienceVolume: 0.2 }));
    const s = loadSettings();
    expect(s.masterVolume).toBe(0.5);
    expect(s.uiVolume).toBe(0.8);
    expect(s.voiceVolume).toBe(1);
    expect(DEFAULT_SETTINGS.uiVolume).toBe(0.8);
  });

  it('round-trips, and clamps out-of-range values', () => {
    saveSettings({ ...DEFAULT_SETTINGS, uiVolume: 0.3, voiceVolume: 0.6 });
    expect(loadSettings()).toMatchObject({ uiVolume: 0.3, voiceVolume: 0.6 });
    expect(sanitizeSettings({ uiVolume: 7, voiceVolume: -1 })).toMatchObject({ uiVolume: 1, voiceVolume: 0 });
    expect(sanitizeSettings({ uiVolume: 'loud' }).uiVolume).toBe(0.8);
  });

  it('shows Menu sounds and Voices in the Audio group, stepped by left and right like the others', () => {
    const audio = SETTING_GROUPS.find((x) => x.title === 'Audio')!;
    expect(audio.rows.map((r) => r.label)).toEqual(['Master volume', 'Music', 'Effects', 'Ambience', 'Menu sounds', 'Voices']);
    const row = settingRow('uiVolume')!;
    expect(row.step(DEFAULT_SETTINGS, -1, false).uiVolume).toBe(0.7);
    expect(row.step({ ...DEFAULT_SETTINGS, uiVolume: 1 }, 1, false).uiVolume).toBe(1);
    expect(row.text(DEFAULT_SETTINGS)).toBe('80%');
    expect(settingRow('voiceVolume')!.range).toEqual({ key: 'voiceVolume', min: 0, max: 1, step: 0.1 });
  });
});
