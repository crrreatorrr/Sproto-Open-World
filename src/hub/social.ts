/**
 * Asking somebody to be friends, blocking them and reporting them, from the game. The hub's feature
 * `friends.v1` and hub SDK 0.17.0 (`rpc`) make that possible. The vendored 0.16.1 has neither, so every
 * member is optional here and looked for by its name: without it each call answers `off`, and nothing is
 * sent. Undoing a block is for the plaza alone.
 *
 * The user id only passes through. It is never logged, and no error of the SDK is either.
 */

/** The parts of the hub SDK used here (`HubLink.api`). */
export interface SocialApi {
  supports?(feature: 'friends.v1'): boolean;
  rpc?(id: string, body: object): Promise<unknown>;
  sessionState?(): { status: string };
}

/** The hub's fixed reasons, in the words of the plaza. */
export const REPORT_REASONS = [
  { reason: 'harassment', label: 'Mean to me or others' },
  { reason: 'hate', label: 'Hate' },
  { reason: 'sexual', label: 'Sexual' },
  { reason: 'spam', label: 'Spam' },
  { reason: 'cheating', label: 'Cheating' },
  { reason: 'name', label: 'Bad name' },
  { reason: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['reason'];

/**
 * Why the hub did not do it: the visit is `ended`, too many (`limit`), `off` in this hub or SDK, work on
 * the hub (`later`), or a reason about the two players. `refused` is one this game has no words for.
 * `unknown`: no answer that says so. It may or may not have been done.
 */
export type Refusal =
  | 'ended' | 'limit' | 'off' | 'later' | 'guest' | 'gone' | 'self' | 'muted' | 'blocked'
  | 'friends-full' | 'requests-full' | 'blocks-full' | 'not-reportable' | 'refused' | 'unknown';

export type Answer =
  /** `friends`: they had asked as well, so the two are friends now. */
  | { ok: true; friends?: boolean }
  /** `retryAt`: when it can be tried again (ms since 1970), if the hub says so. */
  | { ok: false; why: Refusal; retryAt?: number };

const REFUSALS: Readonly<Record<string, Refusal>> = {
  session_closed: 'ended', no_session: 'ended', unauthorized: 'ended', session_expired: 'ended', session_superseded: 'ended', not_game_session: 'ended',
  rate_limited: 'limit', too_soon: 'limit',
  unsupported: 'off', wrong_scope: 'off',
  maintenance: 'later',
  sign_in_required: 'guest',
  not_found: 'gone',
  self: 'self',
  muted: 'muted',
  blocked_by_you: 'blocked',
  friends_full: 'friends-full',
  requests_full: 'requests-full',
  blocks_full: 'blocks-full',
  bad_target: 'not-reportable',
};
/** Codes of the SDK itself for a call that got no answer. */
const UNANSWERED: ReadonlySet<string> = new Set(['timeout', 'network', 'rpc_failed']);

/** What an error of the SDK means. One without a code, or of a server that failed, says nothing about what was done. */
export function refusalOf(error: unknown): Extract<Answer, { ok: false }> {
  const e = (typeof error === 'object' && error !== null ? error : {}) as { code?: unknown; status?: unknown; retryAt?: unknown };
  const code = typeof e.code === 'string' ? e.code : '', why = Object.hasOwn(REFUSALS, code) ? REFUSALS[code] : null;
  if (why) return { ok: false, why, ...(why === 'limit' && typeof e.retryAt === 'number' && Number.isFinite(e.retryAt) ? { retryAt: e.retryAt } : {}) };
  if (!code || UNANSWERED.has(code) || (typeof e.status === 'number' && e.status >= 500)) return { ok: false, why: 'unknown' };
  return { ok: false, why: 'refused' };
}

/** The hub's calls about another player, for this visit. None of them throws. */
export class SocialCalls {
  private over = false;

  /** `guest`: whether the player is one now. The hub lets a guest block and report, and have no friends. */
  constructor(private readonly api: SocialApi | null, private readonly guest: () => boolean) {}

  get isGuest(): boolean {
    return this.guest();
  }

  /** The visit is over: the hub has said so, or the SDK knows. */
  get ended(): boolean {
    return this.over || this.api?.sessionState?.().status === 'ended';
  }

  async befriend(userId: string): Promise<Answer> {
    if (this.isGuest) return { ok: false, why: 'guest' };
    const answer = await this.call('friends.add', { userId });
    if (!answer.ok) return answer;
    // An older hub does not say. Then nothing is known but that the request was taken.
    return { ok: true, friends: (answer.body as { state?: unknown } | null)?.state === 0 };
  }

  async block(userId: string): Promise<Answer> {
    const answer = await this.call('friends.block', { userId });
    return answer.ok ? { ok: true } : answer;
  }

  async report(userId: string, reason: ReportReason): Promise<Answer> {
    const answer = await this.call('social.report', { userId, reason });
    return answer.ok ? { ok: true } : answer;
  }

  private async call(id: string, body: object): Promise<{ ok: true; body: unknown } | Extract<Answer, { ok: false }>> {
    if (this.ended) return { ok: false, why: 'ended' };
    const { api } = this;
    if (typeof api?.rpc !== 'function' || api.supports?.('friends.v1') !== true) return { ok: false, why: 'off' };
    try {
      return { ok: true, body: await api.rpc(id, body) };
    } catch (error) {
      const refusal = refusalOf(error);
      if (refusal.why === 'ended') this.over = true;
      return refusal;
    }
  }
}
