import { beginHubVisit, createHubSdk } from '@metaverse/hub-sdk/core';
import { createMockHub, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';
import { startHub, type HubLink } from '../../src/hub/link';

/**
 * Two friends on the SDK's own mock hub, who can be in a party: `me`, whose pages these tests open, and
 * `lea`, who leads it. Everything between a page and this hub is the real SDK.
 */
export const GAME = 'sproto-open-world';
const ME = 'me', LEA = 'lea';

interface Travel { travelId: string; seats: { userId: string; state: string }[] }

export class PartyHub {
  readonly hub: MockHub;

  constructor(opts: Parameters<typeof createMockHub>[0] = {}) {
    this.hub = createMockHub({ ...opts, player: { id: ME, name: 'sprout', ...opts.player } });
    this.hub.player(LEA).name = 'lea';
  }

  /** Lea asks, and I say yes. */
  async meet(): Promise<void> {
    const { hub } = this;
    hub.player(ME).befriend(LEA);
    await hub.plaza(LEA).rpc('party.invite', { userId: ME });
    const { invites } = await hub.plaza(ME).rpc<{ invites: { inviteId: string }[] }>('party.get');
    await hub.plaza(ME).rpc('party.respond', { inviteId: invites[0].inviteId, accept: true });
  }

  /** Lea picks a game for everyone. Gives the trip's id. */
  async travel(game: string): Promise<string> {
    return (await this.hub.plaza(LEA).rpc<{ party: { travel: Travel } }>('party.travel', { game })).party.travel.travelId;
  }

  async leave(): Promise<void> {
    await this.hub.plaza(LEA).rpc('party.leave');
  }

  /** What became of my place, as Lea sees it. */
  async seat(): Promise<string | undefined> {
    const { party } = await this.hub.plaza(LEA).rpc<{ party: { travel: Travel | null } | null }>('party.get');
    return party?.travel?.seats.find((one) => one.userId === ME)?.state;
  }

  calls(rpc: string): number {
    return this.hub.calls(rpc).length;
  }

  /** My page of this game: from its ring in the plaza, on a trip or alone. */
  async page(travel?: string): Promise<MockPage> {
    return this.hub.page(GAME, { hash: await this.hub.enter(GAME, travel ? { travel } : {}) });
  }

  /** The page loads, in the order of main.ts and link.ts. */
  async load(page: MockPage): Promise<{ link: HubLink; fromPlaza: boolean }> {
    const { kind } = beginHubVisit(GAME, page.visit);
    const api = createHubSdk(page.env), link = await startHub({ api, starting: true, navigate: () => {} }).ready;
    // An older hub says who somebody is only in the token, and the mock's tokens have no name in them.
    if (link.status === 'guest' && !link.init?.account) link.adopt(api.getSession!()!, 'sprout', link.init);
    return { link, fromPlaza: kind === 'portal' };
  }
}
