import { HubSdkError } from '@metaverse/hub-sdk/core';
import type { SocialApi } from '../../src/hub/social';

/**
 * A pretended hub for friends, blocks and reports, by the rules of its contract that matter in a game:
 * what the hub SDK has for it (`supports`, `rpc`, `sessionState`), for one account.
 */
export type Trouble = 'offline' | 'silent' | 'broken' | { code: string; status?: number; retryAt?: number };

export class SocialHub implements SocialApi {
  readonly calls: { id: string; body: Record<string, unknown> }[] = [];
  /** Who has asked this player already. */
  readonly asking = new Set<string>();
  readonly blocked = new Set<string>();
  trouble: Trouble | null = null;
  on = true;
  session = 'live';
  /** The answers wait until `answer` lets them go. */
  slow = false;
  private waiting: (() => void)[] = [];

  supports(feature: string): boolean {
    return this.on && feature === 'friends.v1';
  }
  sessionState(): { status: string } {
    return { status: this.session };
  }
  async rpc(id: string, body: object): Promise<unknown> {
    this.calls.push({ id, body: body as Record<string, unknown> });
    if (this.slow) await new Promise<void>((go) => this.waiting.push(go));
    const { trouble } = this, u = (body as { userId: string }).userId;
    if (trouble === 'offline') throw new TypeError('Failed to fetch');
    if (trouble === 'silent') throw new HubSdkError('timeout', `${id} timed out`);
    if (trouble === 'broken') throw new HubSdkError('rpc_failed', 'failed', 500);
    if (trouble) throw new HubSdkError(trouble.code, trouble.code, trouble.status ?? 400, undefined, undefined, undefined, trouble.retryAt === undefined ? undefined : { retryAt: trouble.retryAt });
    if (id === 'friends.add') return { state: this.asking.has(u) ? 0 : 1 };
    if (id === 'friends.block') this.blocked.add(u);
    return { ok: true };
  }
  answer(): void {
    for (const go of this.waiting.splice(0)) go();
  }
}

/** Everything that has been asked for and answered. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
