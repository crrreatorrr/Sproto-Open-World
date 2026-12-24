/**
 * Who the player has hidden for today: kept on this device, for each hub account by itself, until the
 * day is over here. Only user ids and the day are written, no name. Storage that is full or blocked
 * keeps nothing, and `add` says so.
 */
export const HIDDEN_KEY = 'sow.hidden';

export interface DayStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The day where the player is, as text. */
export const dayOf = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function deviceStorage(): DayStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class HiddenToday {
  private readonly key: string | null;

  /** `account`: the hub account's id, or null without one: then nothing is kept. */
  constructor(account: string | null, private readonly storage: DayStorage | null = deviceStorage()) {
    this.key = account ? `${HIDDEN_KEY}@${account}` : null;
  }

  /** Who is hidden on this day. What another day has left is thrown away. */
  list(day: string): string[] {
    if (!this.key) return [];
    try {
      const text = this.storage?.getItem(this.key);
      if (!text) return [];
      const kept = JSON.parse(text) as { day?: unknown; who?: unknown } | null;
      if (kept?.day === day && Array.isArray(kept.who)) return kept.who.filter((u): u is string => typeof u === 'string');
      this.storage!.removeItem(this.key);
    } catch {
      // Unreadable is as good as empty.
    }
    return [];
  }

  /** False when it was not kept: it then holds for this page only. */
  add(u: string, day: string): boolean {
    // Read anew: another tab of the game may have hidden somebody meanwhile.
    return this.write([...new Set([...this.list(day), u])], day);
  }

  remove(u: string, day: string): boolean {
    return this.write(this.list(day).filter((one) => one !== u), day);
  }

  private write(who: string[], day: string): boolean {
    if (!this.key || !this.storage) return false;
    try {
      if (who.length) this.storage.setItem(this.key, JSON.stringify({ day, who }));
      else this.storage.removeItem(this.key);
      return true;
    } catch {
      return false;
    }
  }
}
