import type { QualityLevel } from './quality';

/** What the Graphics quality setting holds: a level, or `auto` to go by the device. */
export type QualityChoice = QualityLevel | 'auto';

/** What a page can learn about the machine it runs on, as far as `auto` needs it. */
export interface DeviceEnv {
  /** The main pointer is a finger: a phone, a tablet, or a laptop folded into one. */
  coarsePointer: boolean;
  /** The screen's shorter side, in CSS pixels: the same whichever way the device is held. */
  shortSide: number;
  /** Gigabytes, as the browser rounds them. Only Chromium tells: Safari (every iPhone) and Firefox leave it out. */
  memory?: number;
}

/** A touch screen whose shorter side is under this is a phone: the largest are about 480, and tablets start at 600 (CSS px). */
const PHONE_SHORT_SIDE = 600;
/** A tablet with no more memory than this gets Low (GB). */
const SMALL_MEMORY = 4;

/**
 * The quality a choice means on this device. A level means itself. `auto` means:
 *
 *   - Low on a phone: its GPU is small, it slows down as it warms up, and the browser closes a page
 *     that holds too much memory;
 *   - Medium on a tablet, or Low on one that says it has little memory;
 *   - High on anything with a mouse, whatever it says of itself. Some browsers make up the memory and
 *     the processor count, anew each visit (Brave) or the same for everyone (Firefox's privacy mode),
 *     and the picture must not change from one visit to the next.
 */
export function resolveQuality(choice: QualityChoice, env: DeviceEnv): QualityLevel {
  if (choice !== 'auto') return choice;
  if (!env.coarsePointer) return 'high';
  return env.shortSide < PHONE_SHORT_SIDE || (env.memory ?? Infinity) <= SMALL_MEMORY ? 'low' : 'medium';
}

/** This device, read from the browser. One that can't tell (or a test's bare page) counts as a computer. */
function readDevice(): DeviceEnv {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  const screen = globalThis.screen as Screen | undefined;
  return {
    coarsePointer: globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
    shortSide: screen ? Math.min(screen.width, screen.height) : Infinity,
    // Brave's is made up: a tablet there would be Low on one visit and Medium on the next.
    memory: nav && 'brave' in nav ? undefined : nav?.deviceMemory,
  };
}

let device: DeviceEnv | null = null;

/**
 * The quality a choice means here. The device is read once a visit: plugging in a mouse or turning the
 * phone in the middle of play must not rebuild the world.
 */
export function deviceQuality(choice: QualityChoice): QualityLevel {
  device ??= readDevice();
  return resolveQuality(choice, device);
}
