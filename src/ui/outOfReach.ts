/**
 * What the player is shown when a hit or a shot does nothing because they stand past the target's
 * leash (the sim's `outOfReach` event, QA NEW-1): a "Too far" tag over the target, no more than once
 * every `TAG_GAP_SEC` per target (an MG fires ten a second), and once a session a toast that says why.
 */
export const TAG_GAP_SEC = 0.6;

export const OUT_OF_REACH_TOAST = "Too far: it won't come out this far after you, so your hits can't hurt it. Get closer.";

export class OutOfReach {
  private readonly lastTag = new Map<number, number>();
  private told = false;

  /** A hit of the local player's was out of reach at `nowSec`: what to show. */
  hit(target: number, nowSec: number): { tag: boolean; toast: string | null } {
    const last = this.lastTag.get(target);
    const tag = last === undefined || nowSec - last >= TAG_GAP_SEC;
    if (tag) this.lastTag.set(target, nowSec);
    const toast = this.told ? null : OUT_OF_REACH_TOAST;
    this.told = true;
    return { tag, toast };
  }

  /** A new world (a load or a new game): forget the tags, keep the toast said. */
  clear(): void {
    this.lastTag.clear();
  }
}
