/**
 * Where a pet goes: along the way its owner has walked, some metres behind. The owner has stood
 * everywhere on it, so the pet needs no collisions and never asks the simulation anything.
 */
export interface Place { x: number; y: number; z: number }

/** Metres between two crumbs, and how many are kept (12 m of path). */
const SPACING = 0.3;
const CRUMBS = 40;
/** The owner was carried off further than this in one step (m): the way there is not one to walk. */
const BREAK_FLAT = 9;
const BREAK_DROP = 4;
/** A gap longer than this between two crumbs was a jump, and the pet jumps it too: this high per metre. */
const JUMP = 1.2;
const JUMP_HEIGHT = 0.16;

export class PupPath {
  /** Newest first. */
  private readonly crumbs: Place[] = [];
  private readonly head: Place = { x: 0, y: 0, z: 0 };
  /** How far behind the owner the pet is, along the way (m). */
  behind = 0;
  /** The owner's own speed (m/s), smoothed. */
  pace = 0;

  /** False: there is no way from where the owner was, and the pet has to appear beside them. */
  walk(to: Readonly<Place>, dt: number): boolean {
    const { head, crumbs } = this;
    const flat = Math.hypot(to.x - head.x, to.z - head.z);
    const joined = crumbs.length > 0 && flat < BREAK_FLAT && Math.abs(to.y - head.y) < BREAK_DROP;
    if (!joined) {
      crumbs.length = 0;
      crumbs.push({ x: to.x, y: to.y, z: to.z });
      this.behind = this.pace = 0;
    } else {
      this.behind += flat;
      if (dt > 0) this.pace += (flat / dt - this.pace) * (1 - Math.exp(-10 * dt));
    }
    head.x = to.x;
    head.y = to.y;
    head.z = to.z;
    const last = crumbs[0];
    if (joined && Math.hypot(to.x - last.x, to.z - last.z) >= SPACING) {
      crumbs.unshift({ x: to.x, y: to.y, z: to.z });
      if (crumbs.length > CRUMBS) crumbs.length = CRUMBS;
    }
    return joined;
  }

  /** The place `this.behind` metres back along the way (its oldest end, if it is shorter than that). */
  at(out: Place): Place {
    let left = this.behind;
    let a: Place = this.head;
    for (const b of this.crumbs) {
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d >= left && d > 0) {
        const t = left / d;
        const hop = d > JUMP ? Math.sin(Math.PI * t) * d * JUMP_HEIGHT : 0;
        out.x = a.x + (b.x - a.x) * t;
        out.y = a.y + (b.y - a.y) * t + hop;
        out.z = a.z + (b.z - a.z) * t;
        return out;
      }
      left -= d;
      a = b;
    }
    // The pet stands at the oldest crumb: it is no further behind than that.
    this.behind -= left;
    out.x = a.x;
    out.y = a.y;
    out.z = a.z;
    return out;
  }
}
