import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, sanitizeSettings, saveSettings } from '../../src/ui/settings';
import { SETTING_GROUPS, settingRow } from '../../src/ui/settingsRows';

/** The audio settings (docs/audio/SOUND_ARCHITECTURE.md §3.15): the volumes and mute. */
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

  it('shows Menu sounds and Mute in the Audio group, stepped by left and right like the others; Voices is hidden', () => {
    const audio = SETTING_GROUPS.find((x) => x.title === 'Audio')!;
    expect(audio.rows.map((r) => r.label)).toEqual(['Master volume', 'Music', 'Effects', 'Ambience', 'Menu sounds', 'Mute']);
    const row = settingRow('uiVolume')!;
    expect(row.step(DEFAULT_SETTINGS, -1, false).uiVolume).toBe(0.7);
    expect(row.step({ ...DEFAULT_SETTINGS, uiVolume: 1 }, 1, false).uiVolume).toBe(1);
    expect(row.text(DEFAULT_SETTINGS)).toBe('80%');
    // Nothing plays on the voice bus yet: no row, but the value is still kept.
    expect(settingRow('voiceVolume')).toBeUndefined();
  });

  it('every volume persists, clamps and reloads', () => {
    const keys = ['masterVolume', 'musicVolume', 'sfxVolume', 'ambienceVolume', 'uiVolume', 'voiceVolume'] as const;
    const set = Object.fromEntries(keys.map((k, i) => [k, (i + 1) / 10])) as Record<(typeof keys)[number], number>;
    saveSettings({ ...DEFAULT_SETTINGS, ...set });
    expect(loadSettings()).toMatchObject(set);
    for (const k of keys) {
      expect(sanitizeSettings({ [k]: 2 })[k]).toBe(1);
      expect(sanitizeSettings({ [k]: -0.5 })[k]).toBe(0);
      expect(sanitizeSettings({ [k]: Number.NaN })[k]).toBe(DEFAULT_SETTINGS[k]);
      expect(sanitizeSettings({ [k]: '0.5' })[k]).toBe(DEFAULT_SETTINGS[k]);
    }
    // A volume row's step stays inside 0..1 too.
    for (const k of keys.filter((x) => x !== 'voiceVolume')) {
      expect(settingRow(k)!.step({ ...DEFAULT_SETTINGS, [k]: 0 }, -1, false)[k]).toBe(0);
      expect(settingRow(k)!.step({ ...DEFAULT_SETTINGS, [k]: 1 }, 1, false)[k]).toBe(1);
    }
  });

  it('muted defaults off, persists and reloads, and never touches the volumes', () => {
    expect(DEFAULT_SETTINGS.muted).toBe(false);
    store.set(SETTINGS_KEY, JSON.stringify({ masterVolume: 0.4 }));
    expect(loadSettings().muted).toBe(false);
    saveSettings({ ...DEFAULT_SETTINGS, muted: true, masterVolume: 0.4 });
    expect(JSON.parse(store.get(SETTINGS_KEY)!).muted).toBe(true);
    expect(loadSettings()).toMatchObject({ muted: true, masterVolume: 0.4 });
    expect(sanitizeSettings({ muted: 'yes' }).muted).toBe(false);
    expect(sanitizeSettings({ muted: 1 }).muted).toBe(false);
  });

  it('the Mute row toggles with left, right or A, and reads On / Off', () => {
    const row = settingRow('muted')!;
    expect(row.range).toBeUndefined();
    expect(row.text(DEFAULT_SETTINGS)).toBe('Off');
    const on = row.step(DEFAULT_SETTINGS, 1, true);
    expect(on.muted).toBe(true);
    expect(row.text(on)).toBe('On');
    expect(row.step(on, -1, false).muted).toBe(false);
    expect(on.masterVolume).toBe(DEFAULT_SETTINGS.masterVolume);
  });

  it('keeps the motion settings the audio reads (Screen flashes softens the tinnitus)', () => {
    saveSettings({ ...DEFAULT_SETTINGS, flash: 'reduced' });
    expect(loadSettings().flash).toBe('reduced');
  });

  it('the graphics quality starts at Automatic, and a level already saved is kept', () => {
    expect(loadSettings().quality).toBe('auto');
    for (const quality of ['low', 'medium', 'high'] as const) {
      store.set(SETTINGS_KEY, JSON.stringify({ quality }));
      expect(loadSettings().quality).toBe(quality);
    }
    saveSettings({ ...DEFAULT_SETTINGS });
    expect(loadSettings().quality).toBe('auto');
    expect(sanitizeSettings({ quality: 'ultra' }).quality).toBe('auto');
  });

  it('on a touch device a High saved before Automatic is read as Automatic; any other saved level stays', () => {
    const m = globalThis as { matchMedia?: unknown };
    const hadMedia = m.matchMedia;
    const stored = (save: object, coarse: boolean) => {
      m.matchMedia = (q: string) => ({ matches: coarse && q === '(pointer: coarse)' });
      store.set(SETTINGS_KEY, JSON.stringify(save));
      return loadSettings().quality;
    };
    const { touchSensitivity: _new, ...old } = DEFAULT_SETTINGS;
    try {
      expect(stored({ ...old, quality: 'high' }, true)).toBe('auto');
      // Lower ones were chosen, and so was a High saved since; a computer keeps its High.
      expect(stored({ ...old, quality: 'medium' }, true)).toBe('medium');
      expect(stored({ ...old, quality: 'low' }, true)).toBe('low');
      expect(stored({ ...DEFAULT_SETTINGS, quality: 'high' }, true)).toBe('high');
      expect(stored({ ...old, quality: 'high' }, false)).toBe('high');
    } finally {
      m.matchMedia = hadMedia;
    }
  });

  it('the Graphics quality row goes from Automatic through Low, Medium and High, and round with A', () => {
    const row = settingRow('quality')!;
    let s = { ...DEFAULT_SETTINGS };
    const seen = [row.text(s)];
    for (let i = 0; i < 4; i++) seen.push(row.text((s = row.step(s, 1, true))));
    expect(seen).toEqual(['Automatic', 'Low', 'Medium', 'High', 'Automatic']);
    expect(row.step(DEFAULT_SETTINGS, -1, false).quality).toBe('auto');
  });

  it('Other players goes from Everyone through Friends to Off, is kept, and starts at Everyone in an older save', () => {
    const row = settingRow('others')!;
    expect(loadSettings().others).toBe('everyone');
    store.set(SETTINGS_KEY, JSON.stringify({ quality: 'low' }));
    expect(loadSettings().others).toBe('everyone');
    let s = { ...DEFAULT_SETTINGS };
    const seen = [row.text(s)];
    for (let i = 0; i < 3; i++) seen.push(row.text((s = row.step(s, 1, true))));
    expect(seen).toEqual(['Everyone', 'Friends', 'Off', 'Everyone']);
    expect(row.step({ ...DEFAULT_SETTINGS, others: 'off' }, 1, false).others).toBe('off');
    saveSettings({ ...DEFAULT_SETTINGS, others: 'off' });
    expect(loadSettings().others).toBe('off');
    expect(sanitizeSettings({ others: 'nobody' }).others).toBe('everyone');
  });

  it('has a look speed each for the mouse, the stick and a finger, on the same scale', () => {
    const look = SETTING_GROUPS.find((x) => x.title === 'Look and feel')!;
    expect(look.rows.map((r) => r.label)).toEqual(['Mouse sensitivity', 'Stick sensitivity', 'Touch look speed', 'Invert look Y', 'Rumble']);
    const touch = settingRow('touchSensitivity')!;
    expect(touch.range).toEqual({ ...settingRow('mouseSensitivity')!.range, key: 'touchSensitivity' });
    expect(touch.text(DEFAULT_SETTINGS)).toBe('1.0×');
    expect(touch.step(DEFAULT_SETTINGS, 1, false)).toEqual({ ...DEFAULT_SETTINGS, touchSensitivity: 1.1 });
    expect(touch.step({ ...DEFAULT_SETTINGS, touchSensitivity: 3 }, 1, false).touchSensitivity).toBe(3);
    // An older save has none; one out of range comes back inside it.
    expect(sanitizeSettings({ mouseSensitivity: 2 }).touchSensitivity).toBe(1);
    expect(sanitizeSettings({ touchSensitivity: 9 }).touchSensitivity).toBe(3);
    saveSettings({ ...DEFAULT_SETTINGS, touchSensitivity: 1.6 });
    expect(loadSettings().touchSensitivity).toBe(1.6);
  });

  // QA EDGE-11: the system's reduced-motion setting changed neither.
  it("starts shake and flashes at Reduced where the system asks for less motion; a saved choice wins", () => {
    const m = globalThis as { matchMedia?: unknown };
    const hadMedia = m.matchMedia;
    m.matchMedia = (q: string) => ({ matches: q === '(prefers-reduced-motion: reduce)' });
    try {
      expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, shake: 'reduced', flash: 'reduced' });
      store.set(SETTINGS_KEY, JSON.stringify({ masterVolume: 0.4 }));
      expect(loadSettings()).toMatchObject({ masterVolume: 0.4, shake: 'reduced', flash: 'reduced' });
      saveSettings({ ...DEFAULT_SETTINGS, shake: 'full', flash: 'off' });
      expect(loadSettings()).toMatchObject({ shake: 'full', flash: 'off' });
      // An older save's one switch still speaks for both.
      store.set(SETTINGS_KEY, JSON.stringify({ shake: true }));
      expect(loadSettings()).toMatchObject({ shake: 'full', flash: 'full' });
    } finally {
      m.matchMedia = hadMedia;
    }
    store.clear();
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
