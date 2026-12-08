import { afterEach, describe, expect, it } from 'vitest';
import { GUN_KEYS, KEYS } from '../../src/input/bindings';
import {
  CONTROLS_STORAGE_KEY, applyControlPrefs, bindGunKey, bindKey, bindingClash, defaultControlPrefs, sanitizeControlPrefs, saveControlPrefs,
} from '../../src/input/controlPrefs';

/**
 * QA OW-015: the shipped keys stay off the browser's chord keys. Slide sat on Left Ctrl (pressed
 * with W it is Ctrl+W, which closes the tab on Windows and Linux and cannot be cancelled by a page)
 * and Dash on Left Alt (alone it focuses the browser's menu in some browsers).
 */

const CHORD_KEYS = ['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight'];
/** What an older build saved for a player who never touched Slide or Dash: the whole layout. */
const OLD_SLIDE = ['ControlLeft', ''];
const OLD_DASH = ['AltLeft', ''];
const oldSave = (patch: Record<string, unknown> = {}) => {
  const d = defaultControlPrefs();
  return JSON.parse(JSON.stringify({ v: 1, ...d, gunKeys: { ...d.gunKeys, slide: OLD_SLIDE, dash: OLD_DASH }, ...patch }));
};

describe('shipped keys and browser chords (OW-015)', () => {
  afterEach(() => applyControlPrefs(defaultControlPrefs()));

  it('ships no binding on Ctrl, Alt or the system key', () => {
    const all = [...Object.values(KEYS).flat(), ...Object.values(GUN_KEYS).flat()];
    for (const k of CHORD_KEYS) expect(all, k).not.toContain(k);
    expect(GUN_KEYS.slide).toEqual(['KeyB']);
    expect(GUN_KEYS.dash).toEqual(['Digit5']);
    expect(bindingClash(defaultControlPrefs())).toBeNull();
  });

  it('still lets a player put Slide on Ctrl and Dash on Alt', () => {
    const slide = bindGunKey(defaultControlPrefs(), 'slide', 0, 'ControlLeft');
    expect(slide.ok).toBe(true);
    const dash = bindGunKey(defaultControlPrefs(), 'dash', 1, 'AltLeft');
    expect(dash.ok).toBe(true);
  });

  it('moves an older save off the old defaults, and keeps its other choices', () => {
    const jumpOnK = bindKey(defaultControlPrefs(), 'jump', 1, 'KeyK');
    expect(jumpOnK.ok).toBe(true);
    const keys = jumpOnK.ok ? jumpOnK.prefs.keys : {};
    const p = sanitizeControlPrefs(oldSave({ keys }));
    expect(p.gunKeys.slide).toEqual(['KeyB', '']);
    expect(p.gunKeys.dash).toEqual(['Digit5', '']);
    expect(p.keys.jump).toEqual(['Space', 'KeyK']);
  });

  it('keeps Slide or Dash that a player of an older build chose', () => {
    const d = defaultControlPrefs();
    const p = sanitizeControlPrefs(oldSave({ gunKeys: { ...d.gunKeys, slide: ['KeyK', ''], dash: ['AltLeft', 'KeyU'] } }));
    expect(p.gunKeys.slide).toEqual(['KeyK', '']);
    expect(p.gunKeys.dash).toEqual(['AltLeft', 'KeyU']);
  });

  it('keeps the old key when the new one is already taken in that save', () => {
    const d = defaultControlPrefs();
    const p = sanitizeControlPrefs(oldSave({ keys: { ...d.keys, potion: ['KeyB', ''] } }));
    expect(p.keys.potion).toEqual(['KeyB', '']);
    expect(p.gunKeys.slide).toEqual(['ControlLeft', '']);
    expect(p.gunKeys.dash).toEqual(['Digit5', '']);
    expect(bindingClash(p)).toBeNull();
  });

  it('a save from this build keeps Ctrl and Alt when the player chose them', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const r = bindGunKey(defaultControlPrefs(), 'slide', 0, 'ControlLeft');
    if (!r.ok) throw new Error(r.reason);
    saveControlPrefs(r.prefs, storage);
    const raw = JSON.parse(store.get(CONTROLS_STORAGE_KEY)!);
    expect(raw.v).toBe(2);
    expect(sanitizeControlPrefs(raw).gunKeys.slide).toEqual(['ControlLeft', '']);
  });
});
