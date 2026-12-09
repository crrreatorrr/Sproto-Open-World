/**
 * How a running session waits for the expansion (src/app/expansion.ts): it keeps trying. After
 * `JOIN_GIVE_UP_AFTER` failures it gives up waiting, not trying: the host lets the base game's
 * talks and menus go on (only the expansion's regions stay held), says so, and the content still
 * joins whenever a later try lands. No DOM: the host owns the clock, so tests drive it.
 */
import type { RegionContent } from '../content/world/sproutvaleContent';

/** Failed loads before the base game stops waiting. */
export const JOIN_GIVE_UP_AFTER = 3;
/** Between tries (ms). */
export const JOIN_RETRY_MS = 10_000;

export interface JoinHost {
  load(): Promise<Required<RegionContent>>;
  /** False once the session it was started for has ended: nothing more is done for it. */
  alive(): boolean;
  joined(content: Required<RegionContent>): void;
  /** Once, after `JOIN_GIVE_UP_AFTER` failures. */
  gaveUp(err: unknown): void;
  /** Each failure. */
  failed(err: unknown, failures: number): void;
  later(ms: number, run: () => void): void;
}

/** Load the expansion for a session, retrying for as long as it lasts. */
export function joinExpansion(host: JoinHost): void {
  let failures = 0;
  const attempt = (): void => {
    host.load().then(
      (content) => {
        if (host.alive()) host.joined(content);
      },
      (err: unknown) => {
        if (!host.alive()) return;
        failures++;
        host.failed(err, failures);
        if (failures === JOIN_GIVE_UP_AFTER) host.gaveUp(err);
        host.later(JOIN_RETRY_MS, () => {
          if (host.alive()) attempt();
        });
      },
    );
  };
  attempt();
}
