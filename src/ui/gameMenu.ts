import { CLASS_PASSIVES, canWield, classOf } from '../content/classes';
import { isJetpack, ITEMS, TRAVEL_DEVICE, type ItemDef } from '../content/items';
import { installed, isJetPart, JET_PARTS } from '../content/jetpack';
import { NPCS } from '../content/npcs';
import { spellCostMult } from '../content/pachaTraits';
import { BRANCHES, BRANCH_IDS, PERKS, PERK_IDS, SKILL_MAX_RANK, branchTotal, classPerkDef, classSkillDef, classSpellCost, hasPerk, RESPEC_SPROUTS_PER_LEVEL, type Branch } from '../content/progression';
import { QUESTS, type QuestOffer } from '../content/quests';
import { ATTUNE_SLOTS, SPELLS, type SpellId } from '../content/spells';
import { CAVE_AREAS, PACHA_AREAS, SURFACE_AREAS, type AreaDef } from '../content/world/areas';
import { WORLD_CONTENT } from '../content/world/worldContent';
import type { UiAction } from '../sim/commands';
import type { Entity, Progress } from '../sim/entity';
import type { ReadonlySimView } from '../sim/view';
import { spellIcon } from './Hud';
import { spellCard } from './spellCard';
import { spellStats } from '../content/spellStats';
import { mapSignature, renderMap, shrineLabel } from './mapTab';
import { touchBack, type MenuNav, type Screen } from './MenuNav';
import { loadRelicCopy, pressCard, relicKey, relicPad, relicsModel, renderRelics } from './relicsTab';
import { itemIconHtml } from './icons';
import { MENU_TABS, type MenuTab } from './menuTabs';
import { KIND_NAMES, SWAP_RULE, costText, dungeonShrineGroups, gearCompare, inventoryGroups, itemStats, jetPartsText, jetpackText, ownsJetpack, levelProgress, masteryBadge, nextLead, questLog, questOrigin, reachableOffers, readyText, shrineGroups, skillGain, staffTraitText, swapCooldown } from './rpgText';

export { MENU_TABS, type MenuTab } from './menuTabs';

/** What the menu reads and how it acts: the sim's view, the local player, the command queue. */
export interface GameMenuSource {
  view(): ReadonlySimView | null;
  player(): Readonly<Entity> | undefined;
  /** Queue a menu intent for the next tick (it rides a tick even while paused). */
  send(action: UiAction): void;
  /** The quests the player could take right now. */
  questOffers(): QuestOffer[];
  /** The quest "Find a quest" is leading to, if any. */
  questLead(): QuestOffer | null;
  setQuestLead(lead: QuestOffer | null): void;
  /** Gear changes are refused right now (in combat, not at a shrine): ReadonlySimView.gearLocked. */
  gearLocked(): boolean;
  /** A prompt glyph on the active device (keys, or pad buttons). */
  prompt(keys: readonly string[], pad: readonly string[]): string;
  /** A spell slot's cast glyph (1, or LT + X). */
  slotGlyph(slot: number): string;
  /** How to open the quick spell wheel on the active device (L, or LT + D-pad Left). */
  wheelPrompt(): string;
  /** Inside a campaign dungeon, which has no map (QA PLAY-09). */
  inDungeon?(): boolean;
  /** God mode (testing) can be turned on here: dev and QA builds, or `?god=1`. */
  godAllowed(): boolean;
  /** Turn god mode on or off (also for the sessions after this one). */
  setGod(on: boolean): void;
  resume(): void;
  quitToTitle(): void;
  /** Open today's settings screen (sliders, toggles, Controls) over the menu. */
  openSettings(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function button(html: string, onClick: () => void, cls = 'btn'): HTMLButtonElement {
  const b = el('button', cls);
  b.innerHTML = html;
  b.dataset.nav = '';
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** A grid cell (MenuNav's 2-D mode). */
function cell<T extends HTMLElement>(e: T, x: number, y: number): T {
  e.dataset.gx = String(x);
  e.dataset.gy = String(y);
  return e;
}

/** How long a refusal stays up in the menu (ms), as long as a toast in play. */
const REFUSAL_MS = 5000;
const POWER_COLS = 4;
/** Fast-travel buttons per row (the CSS grid matches). */
const TRAVEL_COLS = 3;

/**
 * The one tabbed menu (expansion plan §5): Powers (the spell selector), Skills (the Magic and Combat
 * tree), Gear (weapon, robe, charm with compare deltas; the character's numbers), Relics, Quests,
 * Map and Settings. LB / RB or Q / E switch tabs; Powers, Skills and Relics are 2-D grids. It
 * replaces the Character and Quest log screens. Like every menu it only queues UiActions: the sim decides.
 */
export class GameMenu {
  readonly screen: Screen;
  private readonly el: HTMLElement;
  tab: MenuTab = 'powers';
  /** The spell selector's half-made choice: a slot picked (then a power), or a power picked (then a slot). */
  private pick: { slot: number } | { spell: SpellId | null } | null = null;
  /** The spell whose card the Powers tab shows (the last one focused). */
  private cardSpell: SpellId | null = null;
  private sig = '';
  /** Relics tab: the card in the detail pane, whether compare is open, and a replace waiting on a socket. */
  private relicSelected: string | null = null;
  private relicCompare = false;
  private relicMessage: string | null = null;
  private relicReplace = false;
  private relicCopy: Promise<void> | null = null;
  /** Why the sim refused the last thing tried here: the HUD and its toasts are hidden under this menu (QA PLAY-02). */
  private refusal: { text: string; until: number } | null = null;

  /**
   * `screen` is the shell's (ui/gameMenuShell.ts): the one MenuNav already holds. The menu takes it
   * over, so a menu opened while this module loaded becomes the real one in place.
   */
  constructor(screen: Screen, private readonly nav: MenuNav, private readonly src: GameMenuSource) {
    this.el = screen.el;
    this.screen = Object.assign(screen, {
      render: () => this.render(),
      onBack: () => this.back(),
      onTab: (dir) => this.switchTab(dir),
      focusKey: () => this.tab,
      grid: () => this.tab === 'powers' || this.tab === 'skills' || this.tab === 'relics' || this.tab === 'map',
      onExtra: (input: string) => this.relicExtra(input),
    } satisfies Partial<Screen>);
  }

  /** Show the menu on a tab (Start: the last one; J / View: Quests; I: Gear; the shrine: Skills). */
  open(tab: MenuTab = this.tab): void {
    this.tab = tab;
    this.pick = null;
    this.refusal = null;
    this.sig = '';
  }

  /** The spell selector's pending pick (QA). */
  get pending(): string | null {
    const p = this.pick;
    if (!p) return null;
    return 'slot' in p ? `slot:${p.slot}` : `spell:${p.spell}`;
  }

  private switchTab(dir: -1 | 1): void {
    const i = MENU_TABS.findIndex((t) => t.id === this.tab);
    this.tab = MENU_TABS[(i + dir + MENU_TABS.length) % MENU_TABS.length].id;
    this.pick = null;
    this.relicReplace = false;
  }

  private back(): void {
    if (this.pick) {
      this.pick = null;
      this.nav.refresh();
      return;
    }
    if (this.nav.depth > 1) this.nav.pop();
    else this.src.resume();
  }

  /** Say why the sim refused what was just tried. */
  refuse(text: string): void {
    this.refusal = { text, until: performance.now() + REFUSAL_MS };
  }

  /** Once per frame while the menu is on top: re-render when what it shows changed. */
  frame(): void {
    if (this.refusal && performance.now() >= this.refusal.until) this.refusal = null;
    if (this.nav.top !== this.screen) return;
    const sig = this.signature();
    if (sig === this.sig) return;
    const first = this.sig === '';
    this.sig = sig;
    if (!first) this.nav.refresh();
  }

  private progress(): Readonly<Progress> | undefined {
    return this.src.player()?.progress;
  }

  /** What the open tab shows, and the glyphs of the device in use (they follow it while the menu is up). */
  private signature(): string {
    return `${this.src.prompt(['KeyQ'], ['lb'])}|${this.src.slotGlyph(0)}|${this.refusal?.text}|${this.tabSignature()}`;
  }

  private tabSignature(): string {
    const e = this.src.player();
    const p = e?.progress;
    if (!p) return 'none';
    switch (this.tab) {
      case 'powers': {
        const cds = p.spells.map((s) => Math.ceil((e.combat?.cooldowns[s] ?? 0) / 60)).join(',');
        return `${p.loadout.join(',')}|${p.attuned.join(',')}|${p.spells.join(',')}|${cds}|${p.atShrine}|${e.combat?.action?.kind}|${this.pending}`;
      }
      case 'skills':
        return `${p.points}|${JSON.stringify(p.skills)}|${p.sprouts}|${p.atShrine}|${p.level}`;
      case 'gear': {
        const v = e.vitals;
        return `${JSON.stringify(p.equipment)}|${JSON.stringify(p.inventory)}|${p.level}|${p.xp}|${p.points}|${v?.hpMax}|${v?.staminaMax}|${v?.manaMax}|${this.src.gearLocked()}`;
      }
      case 'relics':
        return `${JSON.stringify(p.relics)}|${this.src.gearLocked()}|${this.relicSelected}|${this.relicCompare}|${this.relicMessage}|${this.relicReplace}|${Object.keys(p.quests).join(',')}`;
      case 'quests':
        return `${p.tracked}|${JSON.stringify(p.quests)}|${this.src.questLead()?.quest}|${this.src.questOffers().map((o) => o.quest).join(',')}`;
      case 'map':
        return e ? `${mapSignature(this.src.view(), e, p, this.src.questLead())}|${p.equipment.staff === TRAVEL_DEVICE}|${!!p.god}|${p.discoveredShrines.join(',')}|${p.lastShrine}` : 'none';
      default:
        return `settings|${this.src.godAllowed()}|${!!p.god}`;
    }
  }

  // --- Layout -----------------------------------------------------------------------------------

  private render(): void {
    this.sig = this.signature();
    const bar = el('div', 'tabs');
    // A finger taps the tabs themselves.
    const key = (k: string, b: string) => {
      if (!this.nav.touch) bar.append(el('kbd', 'tab-key', this.src.prompt([k], [b])));
    };
    key('KeyQ', 'lb');
    for (const t of MENU_TABS) {
      const d = el('div', `tab${t.id === this.tab ? ' active' : ''}`, t.label);
      d.dataset.tab = t.id;
      d.addEventListener('click', () => {
        if (t.id === this.tab) return;
        this.nav.retab(() => {
          this.tab = t.id;
          this.pick = null;
          this.relicReplace = false;
        });
      });
      bar.append(d);
    }
    key('KeyE', 'rb');
    bar.append(touchBack(this.nav, () => (this.pick = null)));
    const body = el('div', `tab-body tab-${this.tab}`);
    const refusal = el('p', 'refusal', this.refusal?.text);
    refusal.setAttribute('role', 'status');
    this.el.replaceChildren(bar, refusal, body);
    const p = this.progress();
    if (!p && this.tab !== 'settings') {
      body.append(el('p', 'note', 'Nothing to show here yet.'));
      return;
    }
    switch (this.tab) {
      case 'powers':
        return this.powers(body, p!);
      case 'skills':
        return this.skills(body, p!);
      case 'gear':
        return this.gear(body, p!);
      case 'relics':
        return this.relics(body, p!);
      case 'quests':
        return this.quests(body, p!);
      case 'map': {
        if (this.src.inDungeon?.()) {
          body.append(el('p', 'note', 'There is no map of this dungeon. The world map works again outside.'));
          return;
        }
        renderMap(body, this.src.view(), this.src.player()!, p!, () => this.nav.retab(() => {
          this.tab = 'quests';
        }), this.src.questLead());
        // The legend is one column above the travel grid: number its rows first, so the pad walks both.
        const legend = [...body.querySelectorAll<HTMLElement>('[data-nav]')];
        legend.forEach((r, i) => cell(r, 0, i));
        const travel = el('div', 'travel');
        this.travel(travel, p!);
        for (const b of travel.querySelectorAll<HTMLElement>('[data-gy]')) b.dataset.gy = String(Number(b.dataset.gy) + legend.length);
        body.append(travel);
        return;
      }
      case 'settings':
        return this.settings(body);
    }
  }

  // --- Relics -----------------------------------------------------------------------------------

  private relicExtra(input: string): boolean {
    if (this.tab !== 'relics') return false;
    const act = relicKey(input) ?? relicPad(input);
    if (act === 'compare') {
      this.compareRelic();
      return true;
    }
    if (act === 'jump') {
      const onSocket = this.nav.focused()?.dataset.socket !== undefined;
      this.nav.focusWhere((e) => onSocket ? e.dataset.id !== undefined : e.dataset.socket === '0');
      return true;
    }
    return false;
  }

  private compareRelic(): void {
    this.relicCompare = !this.relicCompare;
    this.nav.refresh();
  }

  private relicActivate(id: string): void {
    const p = this.progress();
    if (!p) return;
    this.relicSelected = id;
    const result = pressCard(p, id, this.src.gearLocked(), null);
    this.relicMessage = result.replace && this.nav.touch ? 'Your sockets are full. Tap the relic to replace.' : result.message;
    this.relicReplace = result.replace;
    if (result.action) this.src.send(result.action);
    if (result.replace) this.nav.focusWhere((e) => e.dataset.socket !== undefined);
    else this.nav.refresh();
  }

  private relicSocket(socket: number): void {
    const p = this.progress();
    const id = this.relicSelected;
    if (!p || !id || !this.relicReplace) return;
    const result = pressCard(p, id, this.src.gearLocked(), socket);
    this.relicMessage = result.message;
    this.relicReplace = false;
    if (result.action) this.src.send(result.action);
    this.nav.refresh();
  }

  private relics(body: HTMLElement, p: Readonly<Progress>): void {
    if (!this.relicCopy) {
      this.relicCopy = loadRelicCopy().then(() => {
        if (this.tab === 'relics') this.nav.refresh();
      }).catch(() => {
        this.relicCopy = null;
      });
    }
    const seen = (id: string) => id in p.quests;
    const model = relicsModel(p, seen, this.src.gearLocked(), this.relicMessage);
    renderRelics(
      body, model, this.relicSelected, this.relicCompare ? this.relicSelected : null,
      (id) => {
        if (id === this.relicSelected) return;
        this.relicSelected = id;
        // The browser focused a tapped card before the menu did: take it over, or the redraw puts the focus back.
        if (this.nav.touch) this.nav.focusWhere((e) => e.dataset.id === id);
        this.nav.refresh();
      },
      (id) => this.relicActivate(id),
      (socket) => this.relicSocket(socket),
      () => this.compareRelic(),
    );
  }

  // --- Powers (the spell selector) --------------------------------------------------------------

  private cooldown(spell: SpellId): number {
    return this.src.player()?.combat?.cooldowns[spell] ?? 0;
  }

  private equip(slot: number, spell: SpellId | null): void {
    this.pick = null;
    this.src.send({ kind: 'equipSpell', slot, spell });
    this.nav.refresh();
    this.nav.focusWhere((e) => e.dataset.slot === String(slot));
  }

  private powers(body: HTMLElement, p: Readonly<Progress>): void {
    const pick = this.pick;
    const casting = this.src.player()?.combat?.action?.kind === 'cast';
    const costMult = spellCostMult(p.equipment.staff) * classSpellCost(p.class);
    const layout = el('div', 'powers-layout');
    const main = el('div', 'powers-main');
    const card = spellCard(this.cardSpell ?? p.loadout.find((x) => x) ?? p.attuned[0] ?? null, costMult);
    // The card follows the focus: the spell under it, else the last one shown.
    main.addEventListener('focusin', (ev) => {
      const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-power],[data-slot],[data-book]');
      const id = (t?.dataset.power ?? t?.dataset.book ?? (t?.dataset.slot !== undefined ? p.loadout[Number(t.dataset.slot)] : null)) as SpellId | 'none' | null | undefined;
      if (!id || id === 'none') return;
      this.cardSpell = id;
      card.replaceWith(spellCard(id, costMult));
    });
    main.append(el('h3', '', 'Your buttons'));
    const slots = el('div', 'slot-row');
    p.loadout.forEach((id, i) => {
      const picked = !!pick && 'slot' in pick && pick.slot === i;
      const cd = id ? this.cooldown(id) : 0;
      const html = `<kbd>${this.src.slotGlyph(i)}</kbd>${spellIcon(id)}<span class="name">${id ? SPELLS[id].name : 'Empty'}</span><span class="state">${id ? readyText(cd) : '—'}</span>`;
      const b = cell(button(html, () => this.slotPressed(i), `btn slot-card${picked ? ' picked' : ''}${id ? '' : ' empty'}${cd > 0 ? ' cooling' : ''}`), i, 0);
      b.dataset.slot = String(i);
      slots.append(b);
    });
    main.append(slots);
    const hint = pick
      ? 'slot' in pick
        ? `Choose a spell for button ${pick.slot + 1}.`
        : `Choose a button for ${pick.spell ? SPELLS[pick.spell].name : 'clearing'}.`
      : `Pick a button, then a spell (or a spell, then a button).${this.nav.touch ? '' : ` Away from here, hold ${this.src.wheelPrompt()} for the quick wheel.`}`;
    main.append(el('p', 'note rule', p.atShrine ? 'You are at a shrine: swaps are free, and you can attune spells below.' : SWAP_RULE), el('p', 'note pick', casting ? 'Finish casting to change powers.' : hint));
    main.append(el('h3', '', `Attuned · ${p.attuned.length} / ${ATTUNE_SLOTS}`));
    const grid = el('div', 'power-grid');
    const choices: (SpellId | null)[] = [...p.attuned, null];
    choices.forEach((id, k) => {
      const inSlot = id ? p.loadout.indexOf(id) : -1;
      const picked = !!pick && 'spell' in pick && pick.spell === id;
      let state: string;
      if (!id) state = 'Empty the button';
      else if (inSlot >= 0) state = `On button ${inSlot + 1} · ${readyText(this.cooldown(id))}`;
      else {
        const wait = swapCooldown(id, this.cooldown(id), !!p.atShrine);
        state = wait > 0 ? `Swap in: ${readyText(wait).toLowerCase()}` : 'Swap in: ready';
      }
      const def = id ? SPELLS[id] : null;
      const html = `${spellIcon(id)}<span class="name">${def?.name ?? 'Clear button'}</span>${def ? `<span class="cost">${def.meter ? 'Uses the Surge meter' : `${costText(def.cost * costMult)} mana · ${(def.cooldown / 60).toFixed(def.cooldown % 60 ? 1 : 0)} s`}</span>` : ''}<span class="state">${state}</span>`;
      const b = cell(button(html, () => this.powerPressed(id), `btn power-card${picked ? ' picked' : ''}${inSlot >= 0 ? ' slotted' : ''}`), k % POWER_COLS, 1 + Math.floor(k / POWER_COLS));
      b.dataset.power = id ?? 'none';
      grid.append(b);
    });
    main.append(grid);
    // The spell book: every spell you know. At a shrine, A attunes or lets go.
    const rows = 1 + Math.ceil(choices.length / POWER_COLS);
    main.append(el('h3', '', `Spell book · ${p.spells.length} known`));
    main.append(el('p', 'note', p.atShrine ? `Attune up to ${ATTUNE_SLOTS} spells. Letting one go takes it off its button.` : 'Change which spells are attuned at a shrine.'));
    const book = el('div', 'power-grid book');
    p.spells.forEach((id, k) => {
      const on = p.attuned.includes(id);
      const def = SPELLS[id];
      const st = spellStats(id);
      const full = !on && p.attuned.length >= ATTUNE_SLOTS;
      // By touch the first tap shows the spell's card, and the second does it (`data-tap`, MenuNav).
      const press = this.nav.touch ? '' : ` · ${this.src.prompt(['Enter'], ['a'])} to ${on ? 'let go' : 'attune'}`;
      const state = `${on ? 'Attuned' : 'Not attuned'}${!p.atShrine ? '' : full ? ' · set full' : press}`;
      const html = `${spellIcon(id)}<span class="name">${def.name}</span><span class="cost">${st.categoryName}${st.elementName ? ` · ${st.elementName}` : ''}</span><span class="state">${state}</span>`;
      const b = cell(button(html, () => this.bookPressed(id), `btn power-card${on ? ' attuned-mark' : ' unattuned'}`), k % POWER_COLS, rows + Math.floor(k / POWER_COLS));
      b.dataset.book = id;
      if (p.atShrine && !full) b.dataset.tap = on ? 'Tap again to let go' : 'Tap again to attune';
      book.append(b);
    });
    main.append(book);
    layout.append(main, card);
    body.append(layout);
  }

  private bookPressed(spell: SpellId): void {
    const p = this.progress();
    if (!p?.atShrine) return;
    this.src.send({ kind: 'attuneSpell', spell, on: !p.attuned.includes(spell) });
    this.nav.refresh();
    this.nav.focusWhere((e) => e.dataset.book === spell);
  }

  private slotPressed(slot: number): void {
    const pick = this.pick;
    if (pick && 'spell' in pick) return this.equip(slot, pick.spell);
    this.pick = pick && 'slot' in pick && pick.slot === slot ? null : { slot };
    this.nav.refresh();
    if (this.pick) this.nav.focusWhere((e) => e.dataset.power !== undefined);
  }

  private powerPressed(spell: SpellId | null): void {
    const pick = this.pick;
    if (pick && 'slot' in pick) return this.equip(pick.slot, spell);
    this.pick = pick && 'spell' in pick && pick.spell === spell ? null : { spell };
    this.nav.refresh();
    if (this.pick) {
      const p = this.progress();
      const at = spell && p ? p.loadout.indexOf(spell) : -1;
      const empty = p ? p.loadout.indexOf(null) : -1;
      const slot = at >= 0 ? at : empty >= 0 ? empty : 0;
      this.nav.focusWhere((e) => e.dataset.slot === String(slot));
    }
  }

  // --- Skills -----------------------------------------------------------------------------------

  private skills(body: HTMLElement, p: Readonly<Progress>): void {
    const pts = p.points;
    const cls = classOf(p.class);
    const passive = CLASS_PASSIVES[cls.id];
    const mastery = masteryBadge(p);
    body.append(
      el('p', 'note mastery', mastery.text),
      el('p', 'note points', pts > 0 ? `${pts} skill ${pts === 1 ? 'point' : 'points'} to spend` : mastery.points > 0 ? 'Only Magic points to spend.' : 'No skill points to spend. Level up to earn 2.'),
      el('p', 'note passive', `${cls.name} · ${passive.name}: ${passive.text}`),
    );
    const tree = el('div', 'skill-tree');
    BRANCH_IDS.forEach((br: Branch, x: number) => {
      const col = el('div', `branch ${br}`);
      const total = branchTotal(p.skills, br);
      col.append(el('h3', '', `${BRANCHES[br].name} · ${total}`));
      BRANCHES[br].skills.forEach((id, y) => {
        const r = p.skills[id];
        const max = r >= SKILL_MAX_RANK;
        const def = classSkillDef(p.class, id);
        const pips = Array.from({ length: SKILL_MAX_RANK }, (_, i) => `<i class="${i < r ? 'on' : ''}"></i>`).join('');
        const nextLine = max ? 'Highest rank' : def.signature ? `${def.text}` : `Next rank: ${skillGain(id)}`;
        const html = `<span class="name">${def.name}</span><span class="rank">${r} / ${SKILL_MAX_RANK}</span><span class="pips">${pips}</span><span class="blurb">${nextLine}</span>`;
        const poor = pts + (br === 'magic' ? mastery.points : 0) <= 0;
        const b = cell(button(html, () => this.src.send({ kind: 'spendSkill', skill: id }), `btn skill${max ? ' max' : ''}${poor ? ' poor' : ''}`), x, y);
        b.dataset.skill = id;
        if (!max && !poor) b.dataset.tap = 'Tap again to spend a point';
        col.append(b);
      });
      for (const k of PERK_IDS.filter((k) => PERKS[k].branch === br)) {
        const got = hasPerk(p.skills, k);
        const tier = PERKS[k].at as 10 | 20;
        const cp = classPerkDef(p.class, br, tier);
        const d = el('div', `perk${got ? ' got' : ''}`);
        d.innerHTML = `<span class="name">${cp.name}</span><span class="at">${got ? 'Unlocked' : `${BRANCHES[br].name} ${tier}`}</span><span class="blurb">${cp.text}</span>`;
        col.append(d);
      }
      tree.append(col);
    });
    body.append(tree);
    if (p.atShrine) {
      const cost = RESPEC_SPROUTS_PER_LEVEL * p.level;
      const b = cell(button(`<span class="name">Reset skills</span><span class="price">${cost} Sprouts</span><span class="blurb">Every rank back as points (you have ${p.sprouts}).</span>`, () => this.src.send({ kind: 'respecSkills' }), 'btn item-row respec'), 0, BRANCHES.magic.skills.length);
      b.dataset.tap = `Tap again to pay ${cost} Sprouts`;
      body.append(b);
    } else body.append(el('p', 'hint', 'Spend points anywhere. Reset them at a shrine.'));
  }

  // --- Gear -------------------------------------------------------------------------------------

  private gear(body: HTMLElement, p: Readonly<Progress>): void {
    const e = this.src.player();
    const locked = this.src.gearLocked();
    const cols = el('div', 'columns');
    const stats = el('div', 'stats');
    const row = (k: string, val: string) => {
      const r = el('div', 'stat');
      r.append(el('span', 'k', k), el('span', 'v', val));
      return r;
    };
    const lp = levelProgress(p.level, p.xp);
    const v = e?.vitals;
    const def = e?.combat?.defense;
    stats.append(
      row('Level', String(p.level)),
      row('XP', lp.capped ? `${p.xp} (max level)` : `${lp.into} / ${lp.need}`),
      ...(p.points > 0 ? [row('Skill points', String(p.points))] : []),
      row('Health', String(v?.hpMax ?? '—')),
      row('Stamina', String(v?.staminaMax ?? '—')),
      row('Mana', String(v?.manaMax ?? '—')),
      row('Defense', def ? `${def.physical} physical · ${def.arcane} arcane` : '—'),
      row('Tonics', `${p.tonics.charges} / ${p.tonics.max}`),
      ...(ownsJetpack(p) ? [row('Jetpack', jetpackText(p))] : []),
      row('Sprouts', String(p.sprouts)),
    );
    const gear = el('div', 'gear');
    if (locked) gear.append(el('p', 'note locked', 'Locked in combat: gear changes 5 s after the last enemy loses interest, or at a shrine.'));
    const slot = (label: string, id: string | null) => row(label, id ? (ITEMS[id]?.name ?? id) : 'empty');
    gear.append(el('h3', '', 'Equipped'), slot('Weapon', p.equipment.staff), slot('Robe', p.equipment.robe), slot('Charm', p.equipment.charm));
    const worn = (it: ItemDef) => (it.kind === 'staff' ? ITEMS[p.equipment.staff] : it.kind === 'robe' ? ITEMS[p.equipment.robe] : undefined);
    for (const g of inventoryGroups(p)) {
      gear.append(el('h3', '', KIND_NAMES[g.kind]));
      for (const it of g.items) {
        // A weapon only the other classes can hold is shown, but can't be equipped.
        const wieldable = g.kind !== 'staff' || canWield(p.class, it.item);
        const equippable = wieldable && (g.kind === 'staff' || g.kind === 'robe' || g.kind === 'charm');
        const st = itemStats(it.item);
        const deltas = equippable && !it.equipped ? gearCompare(it.item, worn(it.item)) : [];
        const dl = deltas.length ? `<span class="deltas">${deltas.map((d) => `<b class="${d.delta > 0 ? 'up' : d.delta < 0 ? 'down' : 'same'}">${d.label} ${d.text}</b>`).join('')}</span>` : '';
        // A Jetpack part installs (one per press) while there is room and a Jetpack to take it.
        const part = isJetPart(it.item.id) ? JET_PARTS[it.item.id] : null;
        const on = part ? installed(p.jetParts, part.id) : 0;
        const installable = !!part && it.count > 0 && on < part.max && ownsJetpack(p);
        const action = part
          ? `${installable ? (locked ? 'Locked' : 'Install') : on >= part.max ? 'Full' : it.count > 0 ? 'Needs a Jetpack' : 'Installed'} · ${on}/${part.max}`
          : it.equipped ? (g.kind === 'charm' ? 'Equipped · remove' : 'Equipped') : equippable ? (locked ? 'Locked' : 'Equip') : !wieldable ? (it.item.gun ? 'Guns only' : 'Staffs only') : '';
        const trait = isJetpack(it.item.id) ? `${jetpackText(p)}<br>${jetPartsText(p)}` : staffTraitText(it.item);
        const html = `<span class="name">${itemIconHtml(it.item.id) ?? ''}${it.item.name}${it.count > 1 ? ` ×${it.count}` : ''}</span><span class="price">${action}</span><span class="blurb">${it.item.blurb}${st ? ` · ${st}` : ''}</span>${trait ? `<span class="trait">${trait}</span>` : ''}${dl}`;
        const canPress = installable || (equippable && (!it.equipped || g.kind === 'charm'));
        if (canPress) {
          const b = button(html, () => this.src.send(part ? { kind: 'installPart', item: part.id } : { kind: 'equip', item: it.item.id }), `btn item-row ${it.item.rarity}${locked ? ' locked' : ''}${it.equipped ? ' equipped' : ''}`);
          b.dataset.item = it.item.id;
          if (installable) b.dataset.tap = 'Tap again to install it';
          gear.append(b);
        } else {
          const d = el('div', `item-row static ${it.item.rarity}${it.equipped ? ' equipped' : ''}`);
          d.innerHTML = html;
          gear.append(d);
        }
      }
    }
    cols.append(stats, gear);
    body.append(cols);
  }

  // --- Quests -----------------------------------------------------------------------------------

  /** Back to the game, with the tracker, compass and map on the nearest quest still to do. */
  private findQuest(offers: readonly QuestOffer[], active: readonly string[], p: Readonly<Progress>): void {
    const me = this.src.player()?.tf.pos;
    const view = this.src.view();
    const lead = me && view ? nextLead(offers, me, (id) => view.locate(id), this.src.questLead(), view.world.flags) : null;
    this.src.setQuestLead(lead);
    if (!lead && active.length) this.src.send({ kind: 'track', quest: active[(active.indexOf(p.tracked ?? '') + 1) % active.length] });
    this.src.resume();
  }

  private quests(body: HTMLElement, p: Readonly<Progress>): void {
    const list = el('div', 'list wide');
    const quests = questLog(p);
    // Only the offers the player can get to now are counted and led to (QA QST-03).
    const me = this.src.player()?.tf.pos;
    const view = this.src.view();
    const offers = me && view ? reachableOffers(this.src.questOffers(), me, (id) => view.locate(id), view.world.flags) : this.src.questOffers();
    const active = quests.filter((q) => q.status === 'active');
    if (offers.length || active.length) {
      const lead = this.src.questLead();
      const blurb = lead
        ? `Heading to ${NPCS[lead.npc]?.name ?? lead.npc} for ${QUESTS[lead.quest].title}.${offers.length > 1 ? ' Select to try another.' : ''}`
        : offers.length
          ? `${offers.length} new ${offers.length === 1 ? 'quest' : 'quests'} to take. Leads you to the nearest.`
          : 'No new quests right now. Leads you to your next active quest.';
      const find = button(`<span class="name">Find a quest</span><span class="blurb">${blurb}</span>`, () => this.findQuest(offers, active.map((q) => q.id), p), 'btn item-row quest');
      find.dataset.findQuest = '';
      list.append(find);
    } else {
      list.append(el('p', 'note', quests.length ? 'You have finished every quest on offer.' : 'No quests yet. Villagers may have work for you.'));
    }
    for (const q of quests) {
      const tracked = q.status === 'active' && p.tracked === q.id;
      const lines = q.lines.map((l) => `<span class="obj${l.done ? ' done' : ''}">${l.text}</span>`).join('');
      // A finished quest says who gave it and where, not "Complete" twice (QA QST-11).
      const blurb = q.status === 'complete' ? questOrigin(q.id, (id) => view?.locate(id) ?? null) : q.step;
      const html = `<span class="name">${q.title}</span><span class="price">${q.status === 'complete' ? 'Complete' : tracked ? 'Tracked' : 'Track'}</span><span class="blurb">${blurb}</span>${lines}`;
      if (q.status === 'active') {
        const b = button(html, () => {
          this.src.setQuestLead(null);
          this.src.send({ kind: 'track', quest: q.id });
        }, `btn item-row quest${tracked ? ' tracked' : ''}`);
        b.dataset.quest = q.id;
        list.append(b);
      } else {
        const d = el('div', 'item-row static quest complete');
        d.innerHTML = html;
        list.append(d);
      }
    }
    body.append(list);
  }

  // --- Settings ---------------------------------------------------------------------------------

  private settings(body: HTMLElement): void {
    const list = el('div', 'list');
    list.append(
      button('Resume', () => this.src.resume()),
      button('Settings', () => this.src.openSettings()),
      button('Quit to title', () => this.src.quitToTitle()),
    );
    body.append(list, el('p', 'hint', `The game saves itself at shrines, on quest steps and level-ups.${this.nav.touch ? '' : ' Press N twice to send feedback.'}`));
    if (this.src.godAllowed()) this.god(body);
  }

  /** God mode (testing): the switch. Its travel list is on the Map tab. */
  private god(body: HTMLElement): void {
    const on = !!this.progress()?.god;
    body.append(el('h3', 'god-title', 'God mode (testing)'));
    const list = el('div', 'list');
    list.append(button(on ? 'God mode: <b>On</b>' : 'God mode: <b>Off</b>', () => this.src.setGod(!on)));
    body.append(list, el('p', 'hint', on
      ? "You can't die. Fast travel on the Map tab goes to any shrine or area. Nothing is saved until you quit to the title."
      : "Can't die; level 99, 99 skill points, 99,999 Sprouts, every item (99 of each that stacks), spell and relic. Nothing is saved while it is on."));
  }

  /**
   * God mode's travel, under the map: every shrine and every named area. Everyone else travels by
   * the Brick Phone (RpgMenus' phone screen). The sim checks it all again (systems/travel.ts).
   */
  private travel(body: HTMLElement, p: Readonly<Progress>): void {
    const god = !!p.god;
    body.append(el('h3', 'travel-title', 'Fast travel'));
    if (!god) {
      const held = p.equipment.staff === TRAVEL_DEVICE;
      const owned = held || !!p.inventory[TRAVEL_DEVICE];
      const [press, attack] = this.nav.touch ? ['Tap', 'Attack'] : ['Press', 'Light attack'];
      body.append(el('p', 'hint', held
        ? `${press} ${attack} with the Brick Phone in hand to call a shrine you have used.`
        : owned
          ? `Wield the Brick Phone (Gear) and ${press.toLowerCase()} ${attack} to call a shrine you have used.`
          : 'Trader Pepe sells a Brick Phone: wield it to call any shrine you have used, and go there.'));
      return;
    }
    let y = 0;
    const group = (title: string, places: readonly { name: string; act: UiAction; here?: boolean }[]) => {
      if (!places.length) return;
      body.append(el('p', 'travel-group', title));
      const g = el('div', 'travel-grid');
      places.forEach((t, i) => {
        const b = cell(button(t.here ? `${t.name} <span class="hint">(last rest)</span>` : t.name, () => {
          this.src.send(t.act);
          this.src.resume();
        }), i % TRAVEL_COLS, y + Math.floor(i / TRAVEL_COLS));
        g.append(b);
      });
      y += Math.ceil(places.length / TRAVEL_COLS);
      body.append(g);
    };
    const shrines = WORLD_CONTENT.shrines;
    const shrineRow = (s: { id: string }) => ({ name: shrineLabel(s.id), act: { kind: 'fastTravel', shrine: s.id } as UiAction, here: p.lastShrine === s.id });
    for (const g of shrineGroups(shrines)) group(`Shrines: ${g.title}`, g.shrines.map(shrineRow));
    for (const g of dungeonShrineGroups()) group(`Shrines: ${g.title}`, g.shrines.map(shrineRow));
    const area = (a: AreaDef) => ({ name: a.name, act: { kind: 'godWarp', x: a.x, z: a.z } as UiAction });
    group('Areas: Sproutvale (god mode)', SURFACE_AREAS.map(area));
    group('Areas: the Rootdeep (god mode)', CAVE_AREAS.map(area));
    group('Areas: Pacha (god mode)', PACHA_AREAS.map(area));
  }
}
