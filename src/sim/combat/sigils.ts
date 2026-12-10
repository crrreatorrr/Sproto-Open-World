import { moveElement } from '../../content/elements';
import { ENEMIES, type Affinity, type SigilLesson } from '../../content/enemies';
import type { Entity } from '../entity';
import type { HitInfo } from './hits';

/**
 * The Sigil Constructs of "The Ropes of Magic" (expansion plan §6.10, content/packs/pacha/lessons.ts):
 * each is immune to every hit but its lesson's answer, which lands as an ordinary hit. Burn ticks
 * never pass through here (statuses.ts), so the Embers construct's Burn hurts it as it should. Pure.
 */
function answers(lesson: SigilLesson, target: Entity, info: Pick<HitInfo, 'move' | 'melee' | 'heavy' | 'woven'>): boolean {
  switch (lesson) {
    case 'light':
      return info.move === 'bolt';
    case 'embers':
      return moveElement(info.move) === 'fire';
    case 'frost':
      return !!info.melee && info.heavy && target.combat?.action?.kind === 'frozen';
    case 'storms':
      return info.move === 'chainZap';
    case 'weaving':
      return !!info.woven;
  }
}

/** A hit's damage affinity on `target`: `affinity` as it was, unless a Sigil Construct turns it away. */
export function sigilAffinity(target: Entity, info: Pick<HitInfo, 'move' | 'melee' | 'heavy' | 'woven'>, affinity: Affinity): Affinity {
  const lesson = target.brain ? ENEMIES[target.brain.def]?.sigil : undefined;
  if (!lesson) return affinity;
  return answers(lesson, target, info) ? 'normal' : 'immune';
}
