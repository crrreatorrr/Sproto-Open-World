import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUN_PAD, PAD } from '../../src/input/bindings';
import { defaultControlPrefs, sanitizeControlPrefs } from '../../src/input/controlPrefs';
import { CommandBuilder } from '../../src/input/CommandBuilder';
import { GamepadInput, PAD_BUTTONS } from '../../src/input/Gamepad';
import type { Input } from '../../src/input/Input';
import { readThrow, throwOnPad } from '../../src/input/throwing';
import { TouchInput } from '../../src/input/touch/TouchInput';
import { BTN } from '../../src/sim/commands';

const input = (keys: string[], buttons: string[]) => ({
  isDown: (c: readonly string[]) => c.some((k) => keys.includes(k)), wasPressed: (c: readonly string[]) => c.some((k) => keys.includes(k)),
  pad: {
    isDown: (c: readonly string[]) => c.some((b) => buttons.includes(b)), wasPressed: (c: readonly string[]) => c.some((b) => buttons.includes(b)),
    take: (b: string) => buttons.splice(buttons.indexOf(b), 1),
  },
  touch: new TouchInput(),
}) as unknown as Input;

afterEach(() => {
  PAD.dodge.splice(0, 9, 'b');
  GUN_PAD.reload.splice(0, 9, 'x');
});

describe('the throw buttons', () => {
  it('are 6 and 7, and D-pad Left with RB', () => {
    expect(readThrow(input(['Digit6'], []), false)).toEqual({ down: true, pressed: true, next: false, off: false });
    expect(readThrow(input(['Digit7'], []), false).next).toBe(true);
    expect(readThrow(input([], ['left', 'rb']), false)).toEqual({ down: true, pressed: true, next: true, off: false });
    expect(readThrow(input([], ['rb']), false).next).toBe(false);
  });

  it('keep RB from swinging as well while something is aimed, and only then', () => {
    const held = new Set<string>(), pads = [{ connected: true, mapping: 'standard', id: 'xbox', index: 0, timestamp: 0, axes: [0, 0, 0, 0], buttons: PAD_BUTTONS.map((b) => ({ get pressed() { return held.has(b); }, get value() { return held.has(b) ? 1 : 0; } })) }];
    vi.stubGlobal('navigator', { getGamepads: () => pads });
    const pad = new GamepadInput(), keys = { isDown: () => false, wasPressed: () => false, pad, touch: new TouchInput() } as unknown as Input, commands = new CommandBuilder(keys);
    const frame = (...down: string[]) => {
      held.clear();
      down.forEach((b) => held.add(b));
      pad.endFrame();
      pad.update();
      const press = readThrow(keys, false);
      commands.frame();
      return { ...press, light: (commands.take(0).held & BTN.light) !== 0 };
    };
    frame();
    expect(frame('rb')).toMatchObject({ next: false, light: true });
    frame();
    frame('left');
    expect(frame('left', 'rb')).toMatchObject({ down: true, next: true, light: false });
    expect(frame('left', 'rb')).toMatchObject({ down: true, next: false, light: false });
    // The throw goes, RB still down: no swing until it is pressed again.
    expect(frame('rb')).toMatchObject({ down: false, light: false });
    frame();
    expect(frame('rb').light).toBe(true);
    vi.unstubAllGlobals();
  });

  it('leave D-pad Left to the spell wheel while the modifier is held', () => {
    expect(readThrow(input([], ['lt', 'left']), false).down).toBe(false);
    expect(readThrow(input([], ['lb', 'left']), true).down).toBe(false);
    // Pressed while something is aimed, it calls the throw off. Letting go of D-pad Left would throw.
    expect(readThrow(input([], ['lt', 'left']), false).off).toBe(true);
    expect(readThrow(input([], ['lt']), false).off).toBe(false);
  });

  it('give way to what the player has put on D-pad Left', () => {
    expect(throwOnPad(false) && throwOnPad(true)).toBe(true);
    GUN_PAD.reload.splice(0, 9, 'left');
    expect(throwOnPad(true)).toBe(false);
    PAD.dodge.splice(0, 9, 'left');
    expect(throwOnPad(false)).toBe(false);
    expect(readThrow(input([], ['left']), false).down).toBe(false);
  });

  it('do not take 6 from a player who saved it for a gun', () => {
    const { throw: _, nextThrow: __, ...keys } = defaultControlPrefs().keys;
    const old = { v: 2, ...defaultControlPrefs(), keys };
    const saved = { ...old, gunKeys: { ...old.gunKeys, grapple: ['Digit6', ''] } };
    const p = sanitizeControlPrefs(saved);
    expect(p.gunKeys.grapple[0]).toBe('Digit6');
    expect(p.keys.throw.filter(Boolean)).toEqual([]);
    expect(p.keys.nextThrow[0]).toBe('Digit7');
    expect(sanitizeControlPrefs(old).keys.throw[0]).toBe('Digit6');
    // And it stays that way once the new layout has been saved.
    expect(sanitizeControlPrefs({ v: 2, ...p }).gunKeys.grapple[0]).toBe('Digit6');
  });
});
