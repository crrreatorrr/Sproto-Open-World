import * as THREE from 'three';
import type { SocialCalls } from '../hub/social';
import { GUN_PAD, KEYS, PAD } from '../input/bindings';
import type { Input } from '../input/Input';
import { TOUCH_KEYS } from '../input/touch/TouchInput';
import { Neighbours } from '../net/presence/neighbours';
import type { OthersPart, OthersPicture } from '../net/presence/others';
import type { Person, PresenceRoom } from '../net/presence/room';
import { nextWave, NO_WAVE, Waves, wellTakes, type WaveState } from '../net/presence/wave';
import type { OtherPlayers } from '../render/views/OtherPlayers';
import type { Entity } from '../sim/entity';
import type { MenuNav } from '../ui/MenuNav';
import { PlayersNearby } from '../ui/playersNearby';
import { WaveBubble } from '../ui/waveBubble';

/**
 * Waving at the other players, "waves at you", and "Players nearby" with hide, block, report and ask to
 * be friends, as one thing for App: one for each player who signs in (net/presence/others.ts). It is part
 * of the deferred chunk of the other players (render/views/OtherPlayers.ts). Like them it is a picture:
 * nothing of it reaches the sim, a command or the save.
 */
export interface GreetingHost {
  room: Pick<PresenceRoom, 'people' | 'hasNews' | 'greet' | 'hide' | 'unhide' | 'refresh'>;
  view: Pick<OtherPlayers, 'spotOf'>;
  calls: SocialCalls;
  /** The hub account's id (`HubLink.playerId`). */
  account: string | null;
  nav: MenuNav;
  /** Where the menus are, and where the HUD is. */
  menus: HTMLElement;
  hud: HTMLElement;
  /** A small line at the side (`RpgHud.feed`), and a text over whatever is up (`Hud.toast`). */
  line(text: string): void;
  tell(text: string): void;
  /** The player's own wave has gone out. */
  waved?(): void;
}

/** One frame of play, for the Interact prompt. */
export interface PlayFrame {
  player: Readonly<Pick<Entity, 'tf' | 'progress' | 'riding' | 'combat'>>;
  /** The game's own prompt is up, or a menu has the buttons. */
  taken: boolean;
  input: { wasPressed: Input['wasPressed']; isDown: Input['isDown']; pad: Pick<Input['pad'], 'wasPressed' | 'isDown'>; touch: Pick<Input['touch'], 'takeCut'> };
  /** A gun is in hand (`CommandBuilder.gunLayout`): the pad's spell modifier is another button then. */
  gun: boolean;
}

/** How often an open "Players nearby" looks who is here (ms). */
const LIST_MS = 500;
/** Not asked for the prompt for so long (ms): what was up then is long gone. */
const AWAY_MS = 500;

export class Greeting implements OthersPart {
  readonly people: Neighbours;
  private readonly screen: PlayersNearby;
  private readonly bubble: WaveBubble;
  private readonly waves = new Waves();
  private state: WaveState = NO_WAVE;
  private nextList = 0;
  private asked = -Infinity;
  private readonly ahead = new THREE.Vector3();

  constructor(private readonly host: GreetingHost) {
    this.people = new Neighbours({ room: host.room, calls: host.calls, account: host.account });
    this.screen = new PlayersNearby(host.menus, host.nav, this.people, host.calls, host.tell);
    this.bubble = new WaveBubble(host.hud, host.line);
  }

  greeted(from: Person, atMe: boolean): void {
    if (atMe) this.waves.heard(from, performance.now());
  }

  /** Nobody is here any more, and no bubble stays behind. The prompt goes by who is drawn. */
  cleared(): void {
    this.bubble.hide();
  }

  /** Its player is gone. A list that is open says so, and stays until it is left. */
  closed(): void {
    this.bubble.el.remove();
    this.screen.close();
  }

  frame(f: OthersPicture): void {
    const { host } = this, now = performance.now();
    // After a menu the prompt comes up anew, and settles first.
    if (host.nav.top) this.state = NO_WAVE;
    const ahead = f.camera.getWorldDirection(this.ahead);
    // In a long pause nobody knows who is still there.
    this.people.look(host.room.hasNews ? this.drawn() : [], { ...f.me, ahead: Math.atan2(ahead.x, ahead.z) });
    let news = this.waves.told(now);
    if (news && this.people.hidden(news.who)) {
      this.waves.drop(news.who.u);
      news = this.waves.told(now);
    }
    this.bubble.frame(news, news && host.view.spotOf(news.who), f.camera, f.screen);
    if (now < this.nextList) return;
    this.nextList = now + LIST_MS;
    this.screen.update();
  }

  /** One frame of play: the words for the Interact prompt, or null. Waves when the button is let go on it. */
  prompt({ player, taken, input, gun }: PlayFrame): string | null {
    const now = performance.now(), { pad } = input;
    // With the modifier held the same button casts a spell (input/CommandBuilder.ts).
    const casts = pad.isDown((gun ? GUN_PAD : PAD).spellModifier);
    if (now - this.asked > AWAY_MS) this.state = NO_WAVE;
    this.asked = now;
    this.state = nextWave(this.state, {
      now, me: { ...player.tf.pos, yaw: player.tf.yaw }, people: this.drawn(), word: (who) => this.waves.word(who, now),
      // Whatever else Interact does comes first: getting off the bull, and the well, have no target of their own.
      // A finger on the button "Totem" holds Interact as well, and never means a wave.
      taken: taken || !!player.riding || player.combat?.action?.kind === 'dead' || wellTakes(player) || input.isDown(TOUCH_KEYS.totem) || input.wasPressed(TOUCH_KEYS.totem),
      pressed: input.wasPressed(KEYS.interact) || (!casts && pad.wasPressed(PAD.interact)),
      down: input.isDown(KEYS.interact) || (!casts && pad.isDown(PAD.interact)),
      cut: input.touch.takeCut(KEYS.interact),
    });
    const { wave } = this.state;
    if (wave && this.host.room.greet(wave)) {
      this.waves.sent(wave, now);
      this.host.waved?.();
    }
    return this.state.word;
  }

  /** The screen "Players nearby", over the menu that is up. */
  open(): void {
    this.screen.open();
  }

  /** Who is to be seen, and not only known of. */
  private drawn(): Person[] {
    return this.host.room.people.filter((who) => this.host.view.spotOf(who) !== null);
  }
}
