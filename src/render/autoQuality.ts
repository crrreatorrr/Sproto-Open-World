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
  /** Processor threads, as far as the browser owns up to them. */
  cores?: number;
}

/** A touch screen whose shorter side is under this is a phone: the largest are about 480, and tablets start at 600 (CSS px). */
const PHONE_SHORT_SIDE = 600;
/** A computer with this little memory gets Low; one with no more than the second, and few cores, Medium (GB). */
const TINY_MEMORY = 2;
const SMALL_MEMORY = 4;
const FEW_CORES = 4;

/**
 * The quality a choice means on this device. A level means itself. `auto` means:
 *
 *   - Low on a phone: its GPU is small, it slows down as it warms up, and the browser closes a page
 *     that holds too much memory;
 *   - Medium on a tablet, or Low on one that says it has little memory;
 *   - High on a computer, unless it says it has little memory. Few cores alone prove nothing:
 *     Firefox's privacy mode tells every site two.
 *
 * Brave makes up both numbers, anew each visit, so there they are left out (`readDevice`): the picture
 * must not change from one visit to the next.
 */
export function resolveQuality(choice: QualityChoice, env: DeviceEnv): QualityLevel {
  if (choice !== 'auto') return choice;
  const memory = env.memory ?? Infinity, cores = env.cores ?? Infinity;
  if (env.coarsePointer) return env.shortSide < PHONE_SHORT_SIDE || memory <= SMALL_MEMORY ? 'low' : 'medium';
  if (memory <= TINY_MEMORY) return 'low';
  return memory <= SMALL_MEMORY && cores <= FEW_CORES ? 'medium' : 'high';
}

/** This device, read from the browser. One that can't tell (or a test's bare page) counts as a computer. */
function readDevice(): DeviceEnv {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: number }) | undefined;
  const screen = globalThis.screen as Screen | undefined;
  const madeUp = !!nav && 'brave' in nav;
  return {
    coarsePointer: globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
    shortSide: screen ? Math.min(screen.width, screen.height) : Infinity,
    memory: madeUp ? undefined : nav?.deviceMemory,
    cores: madeUp ? undefined : nav?.hardwareConcurrency,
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
