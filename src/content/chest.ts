import { DT, TICK_HZ } from './tuning';

export const CHEST_OPEN_ANGLE = -1.9;

/** Both the visible lid and its collider rotate about the back hinge, on the fixed sim clock. */
export function chestLidAngle(used: boolean, openedAt: number | undefined, tick: number): number {
  if (!used) return 0;
  const elapsed = openedAt === undefined ? TICK_HZ : Math.max(0, tick - openedAt);
  return CHEST_OPEN_ANGLE * (elapsed >= TICK_HZ ? 1 : 1 - Math.exp(-6 * elapsed * DT));
}
