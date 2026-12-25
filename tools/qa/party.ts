/**
 * The party page (src/app/party.ts) in the running game, on the SDK's own mock hub: you are in a party
 * with Lea, who chooses where it goes. Dev server only, nothing is sent anywhere, nothing is saved:
 *
 *   http://localhost:5180/tools/qa/party.html
 *
 * Start a game, and press the buttons: the party goes to NOBU, or comes here, or its trip ends. The hub's
 * word of it takes a second here (./party.html). "Go" only says that it left. `__party` has the parts.
 *
 *   came=1  you arrive with the party
 */
import type { HubLink } from '../../src/hub/link';
import type { PartyFeature } from '../../src/app/party';
import { PartyHub } from '../../tests/hub/partyHub';

/** What this page needs of the app (src/app/App.ts), some of it private there. */
interface App {
  hubLink: HubLink | null;
  hubLoad: Promise<HubLink | null>;
  party: PartyFeature | null;
  loadParty(link: HubLink, fromPlaza: boolean): Promise<void>;
}
interface Qa { ready: boolean; app: App }

const { app } = await new Promise<Qa>((resolve) => {
  const look = () => {
    const q = (window as unknown as { __qa?: Qa }).__qa;
    if (q?.ready) resolve(q);
    else setTimeout(look, 100);
  };
  look();
});
const came = new URLSearchParams(location.search).get('came') === '1';
const party = new PartyHub();
await party.meet();
const page = await party.page(came ? await party.travel('sproto-open-world') : undefined);
const { link, fromPlaza } = await party.load(page);
// The visit that this page's own address did not begin.
await app.hubLoad;
app.hubLink = link;
app.hubLoad = Promise.resolve(link);
await app.loadParty(link, fromPlaza);

const panel = document.getElementById('party')!;
panel.style.display = 'flex';
const button = (text: string, press: () => unknown) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = () => void press();
  panel.append(b);
};
const cancel = () => party.hub.plaza('lea').rpc('party.travel', { cancel: true });
const signOut = () => party.hub.plaza().rpc('account.sign_out');
button('To NOBU', () => party.travel('nobu'));
button('Come here', () => party.travel('sproto-open-world'));
button('Trip over', cancel);
button('Visit over', signOut);

(window as unknown as { __party: object }).__party = { party, link, page, cancel, signOut, left: () => page.left(), feature: () => app.party };
