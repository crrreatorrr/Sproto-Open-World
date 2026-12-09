import { spellStats } from '../content/spellStats';
import { SPELL_ELEMENTS, SPELLS, type SpellId } from '../content/spells';
import { spellIcon } from './Hud';
import './spellCard.css';

/**
 * A spell's card (spell attunement design): its category and element, one line on what it does, and
 * its stats out of 100. The shrine's spell book, the Powers tab and the quick wheel show it.
 */

const bar = (label: string, value: number | null, text: string, cls = ''): string => {
  const w = value ?? 0;
  return `<div class="stat ${cls}"><span class="label">${label}</span><span class="track"><i style="width:${w}%"></i></span><span class="value">${text}</span></div>`;
};

/** `costMult`: the staff's mana discount (the card shows what a cast really costs). */
export function spellCardHtml(id: SpellId, costMult = 1): string {
  const d = SPELLS[id];
  const s = spellStats(id);
  const el = s.element ? SPELL_ELEMENTS[s.element] : null;
  const chips = `<span class="chip cat ${s.category}">${s.categoryName}</span>${el ? `<span class="chip el" style="--el:${el.color}">${el.name}</span>` : ''}`;
  const mana = s.mana === null ? bar('Mana use', 0, 'Surge', 'mana') : bar('Mana use', s.mana, `${s.mana} · ${Math.round(d.cost * costMult * 10) / 10} mp`, 'mana');
  return `<div class="spell-card-head">${spellIcon(id)}<span class="name">${d.name}</span></div>` +
    `<div class="chips">${chips}</div>` +
    `<p class="blurb">${d.blurb}</p>` +
    `<div class="stats">` +
    bar(s.categoryName, s.rating, String(s.rating), `rating ${s.category}`) +
    mana +
    bar('Speed', s.speed, String(s.speed)) +
    bar('Range', s.range, s.range === null ? 'Self' : `${s.range} · ${s.rangeM} m`) +
    bar('Cooldown', s.cooldown, `${s.cooldown} · ${Math.round(s.cooldownS * 10) / 10} s`, 'cd') +
    `</div>`;
}

/** The card as an element (empty when there is no spell to show). */
export function spellCard(id: SpellId | null, costMult = 1, cls = 'spell-card'): HTMLElement {
  const e = document.createElement('div');
  e.className = cls;
  if (id) e.innerHTML = spellCardHtml(id, costMult);
  else e.classList.add('empty');
  return e;
}
