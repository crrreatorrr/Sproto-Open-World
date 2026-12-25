import type { Person } from './room';

/** The last people seen here, for "Players nearby". In memory only, for as long as the page is open. */
export const SEEN_MAX = 10;

export type Side = 'ahead' | 'right' | 'behind' | 'left';

export interface Seen {
  /** The user id, for hiding, blocking and reporting. Never shown, never logged. */
  readonly u: string;
  /** Class number and, for a friend, the name (./protocol.ts `labelOf`). */
  c: number;
  name?: string;
  /** When they were last seen (ms), how far away (m), and on which side of the picture. */
  at: number;
  away: number;
  side: Side;
}

/** From where the player looks: their place, and the way the camera faces on the ground (radians, 0 is +Z). */
export interface Lookout { x: number; y: number; z: number; ahead: number }

const SIDES: readonly Side[] = ['ahead', 'left', 'behind', 'right'];
/** Angles grow from +Z to +X here, and with +Z ahead of the camera +X is to its left. */
export function sideOf(from: Lookout, x: number, z: number): Side {
  const quarter = (Math.atan2(x - from.x, z - from.z) - from.ahead) / (Math.PI / 2);
  return SIDES[((Math.round(quarter) % 4) + 4) % 4];
}

export class SeenLog {
  private readonly rows = new Map<string, Seen>();

  /** These people are to be seen now. */
  look(people: readonly Person[], from: Lookout, now: number): void {
    for (const p of people) {
      const { x, y, z } = p.now, away = Math.hypot(x - from.x, y - from.y, z - from.z), side = sideOf(from, x, z);
      const row = this.rows.get(p.u);
      if (row) Object.assign(row, { c: p.c, name: p.name, at: now, away, side });
      else this.rows.set(p.u, { u: p.u, c: p.c, name: p.name, at: now, away, side });
    }
    if (this.rows.size > SEEN_MAX) for (const row of this.sorted().slice(SEEN_MAX)) this.rows.delete(row.u);
  }

  /** The latest first, and of those seen at the same time the nearest. Each stays the same object while it is kept. */
  sorted(): Seen[] {
    return [...this.rows.values()].sort((a, b) => b.at - a.at || a.away - b.away);
  }
}
