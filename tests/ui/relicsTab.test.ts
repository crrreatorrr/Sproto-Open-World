import { describe, expect, it, vi } from 'vitest';
import { relicCopy } from '../../src/content/relicCopy';
import { KEEPSAKES, keepsakeIcon } from '../../src/content/relics';
import { newProgress } from '../../src/sim/systems/rpg';
import { MENU_TABS } from '../../src/ui/gameMenu';
import { pressCard, relicKey, relicPad, relicsModel, setRelicCopy } from '../../src/ui/relicsTab';

setRelicCopy(relicCopy);

describe('relics tab', () => {
  it('hides keepsakes from quests the player has not seen, and silhouettes the rest', () => {
    const p = newProgress(['bolt']);
    p.relics!.owned = ['totem_elders_hearth'];
    const seen = (q: string) => q === 'q_wake_up' || q === 'q_watchtower';
    const model = relicsModel(p, seen, false, null);
    expect(model.found).toBe(1);
    expect(model.cards.map((c) => c.id)).toEqual(['relic_drowned_coins', 'totem_elders_hearth']);
    const coins = model.cards[0];
    expect(coins.name).toBe('????');
    expect(coins.locked).toBe(true);
    expect(coins.clue).toContain('bell');
    expect(model.cards[1].name).toBe("Elder's Hearth");
    expect(model.cards[1].equipped).toBe(false);
  });

  it('equips into an empty socket, then asks for a replacement when all three are full', () => {
    const p = newProgress(['bolt']);
    p.relics!.owned = ['relic_drowned_coins', 'relic_gatekeepers_grip', 'relic_hopeglass', 'relic_drakeplume'];
    p.relics!.sockets = ['relic_drowned_coins', 'relic_gatekeepers_grip', 'relic_hopeglass'];
    const open = pressCard(p, 'relic_drakeplume', false, null);
    expect(open.replace).toBe(true);
    expect(open.action).toBeNull();
    const placed = pressCard(p, 'relic_drakeplume', false, 1);
    expect(placed.action).toEqual({ kind: 'equipRelic', item: 'relic_drakeplume', socket: 1 });
    expect(pressCard(p, 'relic_drakeplume', true, null).message).toContain('Locked in combat');
  });

  it('pad compare is X and jump is Y; keyboard compare is C', () => {
    expect(relicPad('x')).toBe('compare');
    expect(relicPad('y')).toBe('jump');
    expect(relicPad('a')).toBeNull();
    expect(relicKey('KeyC')).toBe('compare');
    expect(relicKey('Tab')).toBe('jump');
    expect(relicKey('KeyF')).toBe('equip');
  });

  it('sits between Gear and Quests', () => {
    expect(MENU_TABS.map((t) => t.id)).toEqual(['powers', 'skills', 'gear', 'relics', 'quests', 'map', 'settings']);
  });

  it('points each card at a lazy icon url, not an inlined glyph', () => {
    expect(keepsakeIcon('relic_drowned_coins')).toEqual({
      png: '/assets/icons/keepsakes/coins-of-the-drowned-kingdom.png',
      svg: '/assets/icons/keepsakes/coins-of-the-drowned-kingdom.svg',
    });
    expect(keepsakeIcon('totem_elders_hearth')?.svg).toBe('/assets/icons/keepsakes/elders-hearth.svg');
    expect(KEEPSAKES.every((k) => keepsakeIcon(k.id)?.png.endsWith(`${k.slug}.png`))).toBe(true);
  });

  it('finds the icon files when the game is served from a folder, as it is in the hub', () => {
    vi.stubEnv('BASE_URL', '/games/open-world/');
    try {
      expect(keepsakeIcon('totem_elders_hearth')?.svg).toBe('/games/open-world/assets/icons/keepsakes/elders-hearth.svg');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
