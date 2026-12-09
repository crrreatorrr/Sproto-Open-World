/**
 * The tabbed menu's tabs (ui/gameMenu.ts). Kept apart from the menu itself, which loads once play
 * has started (ui/gameMenuShell.ts), so the shell can switch tabs while it loads.
 */
export type MenuTab = 'powers' | 'skills' | 'gear' | 'relics' | 'quests' | 'map' | 'settings';

export const MENU_TABS: readonly { id: MenuTab; label: string }[] = [
  { id: 'powers', label: 'Powers' },
  { id: 'skills', label: 'Skills' },
  { id: 'gear', label: 'Gear' },
  { id: 'relics', label: 'Relics' },
  { id: 'quests', label: 'Quests' },
  { id: 'map', label: 'Map' },
  { id: 'settings', label: 'Settings' },
];
