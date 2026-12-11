/**
 * Pacha's residents (expansion plan §5.6, §10.8), made the way packs/life.ts makes the rest: the
 * Grand Wizard's three apprentices practising at the Spellcourt (each walks a short loop and gives a
 * tip about one element), and the Talking Mushrooms, a ring in the Waking Glade that never moves.
 * Each is an `npc_<id>` greybox villager of its own height with one bark as you pass; the
 * mushrooms' `talking_mushrooms_barks` graph (sim/systems/wander.ts) lets each of the four speak in
 * turn as your Act Two goes on. Every route was found on the baked world, out of every camp's sight
 * (tests/content/pacha-secrets.test.ts runs life.ts's `routeProblems` on them).
 *
 * The dialogue and barks are the draft's (docs/dialogue-drafts/pacha.md §4, §5, "Barks"), pending the
 * owner's review. Pure data; only `import type` from the registries.
 */
import type { DialogueGraph } from '../../dialogue';
import type { NpcDef } from '../../npcs';
import type { RegionContent } from '../../world/sproutvaleContent';

type Task = NonNullable<NpcDef['route']>['task'];

/** A resident on its loop, with one bark (life.ts's `resident`). */
const resident = (id: string, name: string, height: number, radius: number, points: [number, number][], task: Task, pause: number): NpcDef => ({
  id, name, model: `npc_${id}`, dialogue: id, body: { radius, height }, route: { points, pause, ...(task ? { task } : {}) }, bark: 'bark',
});

export const RESIDENT_NPCS: Record<string, NpcDef> = {
  // The Spellcourt's south rim, clear of its Motes and of the lesson Constructs at its centre: each paces between two rune circles.
  fizz: resident('fizz', 'Fizz', 1.5, 0.35, [[5320, 85], [5324, 85]], 'play', 5),
  mira: resident('mira', 'Mira', 1.5, 0.35, [[5300, 82], [5300, 85]], 'play', 6),
  spud: resident('spud', 'Spud', 1.4, 0.35, [[5334, 92], [5334, 95]], 'play', 5),
  // A ring of small mushrooms, glowing: they stay where they grew.
  talking_mushrooms: { id: 'talking_mushrooms', name: 'The Talking Mushrooms', model: 'npc_talking_mushrooms', dialogue: 'talking_mushrooms', body: { radius: 0.7, height: 0.7 }, bark: 'bark' },
};

const at = (id: string, x: number, y: number, z: number, yaw = 0): RegionContent['npcs'][number] => ({ id, npc: id, pos: [x, y, z], yaw });

export const RESIDENT_REGION: Partial<RegionContent> = {
  npcs: [
    at('fizz', 5324, 40, 85, Math.PI),
    at('mira', 5300, 40, 85, Math.PI),
    at('spud', 5334, 40, 95, -Math.PI / 2),
    // In the Waking Glade, between Fennel's workshop and the Spire.
    at('talking_mushrooms', 5515, 40, 175),
  ],
};

export const RESIDENT_DIALOGUE: Record<string, DialogueGraph> = {
  fizz: {
    id: 'fizz',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Fizz', text: 'Fire keeps hitting after you stop casting. Let it simmer, then step back!' },
      hello: {
        speaker: 'Fizz',
        text: 'Stand back! Fire practice! I have only singed the one eyebrow today. Do you want a tip? It is about fire.',
        choices: [
          { text: 'Go on.', next: 'tip' },
          { text: 'Maybe later.' },
        ],
      },
      tip: {
        speaker: 'Fizz',
        text: 'Fire does not hit hard, it keeps hitting. Burn ticks. Cast it, then back off and let it simmer. Do not stand in it. I have learned that twice.',
      },
    },
  },
  mira: {
    id: 'mira',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Mira', text: 'Chill stacks until it freezes solid. Follow it with something heavy.' },
      hello: {
        speaker: 'Mira',
        text: 'Shh. I am almost holding a snowflake. I have been almost holding it since lunch. Want a tip? It is about frost.',
        choices: [
          { text: 'Please.', next: 'tip' },
          { text: 'Sorry to interrupt.' },
        ],
      },
      tip: {
        speaker: 'Mira',
        text: 'Chill builds in stacks, and enough stacks freeze the thing solid. A heavy blow then shatters it. Patience first, and a hammer after.',
      },
    },
  },
  spud: {
    id: 'spud',
    entry: [{ node: 'hello' }],
    nodes: {
      bark: { speaker: 'Spud', text: 'Chain Zap jumps between targets! Stand where they bunch up. Not near me.' },
      hello: {
        speaker: 'Spud',
        text: 'Hello! Do not move! I mean, you can move. Away. I am doing lightning. Do you want a tip? It is about storms.',
        choices: [
          { text: 'Sure.', next: 'tip' },
          { text: 'I will step back first.' },
        ],
      },
      tip: {
        speaker: 'Spud',
        text: 'Chain Zap jumps from one thing to the next, so fight where they bunch up. Also, do not wear metal hats. I zapped my own, once.',
      },
    },
  },
  talking_mushrooms: {
    id: 'talking_mushrooms',
    entry: [{ node: 'ring' }],
    nodes: {
      bark: { speaker: 'Morel', text: 'Do not step in the ring. It is rude, and the soil remembers.' },
      ring: {
        speaker: 'Morel',
        text: 'Gather round, everyone. The tall one has come to stare. Pretend to be ordinary mushrooms.',
        next: 'ring_menu',
      },
      ring_menu: {
        speaker: 'Button',
        text: 'Hello! You are very tall! Ask us things! Morel says we must not shout, so I am shouting quietly!',
        choices: [
          { text: 'Who is in charge here?', next: 'who' },
          { text: 'Any advice?', next: 'advice' },
          { text: 'What do you think of the Grand Wizard?', next: 'wizard' },
          { text: 'Goodbye, all.' },
        ],
      },
      who: {
        speaker: 'Morel',
        text: 'I am, of course. I am the oldest, the roundest and the best at standing still. The others are mushrooms. I am a fungus.',
        next: 'who2',
      },
      who2: { speaker: 'Button', text: 'Nobody is in charge! It rains, and we are all in charge! Morel just stands in the middle!', next: 'ring_menu' },
      advice: {
        speaker: 'Parasol',
        text: 'Burn the puffy ones. Puffcaps. They breathe sleep at you. We are not related. Please do not say we are related.',
        next: 'ring_menu',
      },
      wizard: {
        speaker: 'Stump',
        text: 'He talks to us in the mornings. We think he is lonely. He says he is merely old. Both can be true, if the beard is long.',
        next: 'wizard2',
      },
      wizard2: { speaker: 'Parasol', text: 'The beard is real, by the way. We checked. It checked back.', next: 'ring_menu' },
    },
  },
  // Each mushroom has its bark (the draft's "Barks"): who speaks up moves on as your Act Two does.
  talking_mushrooms_barks: {
    id: 'talking_mushrooms_barks',
    entry: [
      { if: [{ questDone: 'q_wizards_gifts' }], node: 'stump' },
      { if: [{ questDone: 'q_ropes_of_magic' }], node: 'parasol' },
      { if: [{ questDone: 'q_waking_in_pacha' }], node: 'button' },
      { node: 'morel' },
    ],
    nodes: {
      morel: { speaker: 'Morel', text: 'Do not step in the ring. It is rude, and the soil remembers.' },
      button: { speaker: 'Button', text: 'You are very tall! Why are you so tall? Nobody asked!' },
      parasol: { speaker: 'Parasol', text: 'Puffcaps puff sleep spores. Burn them first. We are not related.' },
      stump: { speaker: 'Stump', text: 'The Wizard talks to us each morning. We think he is lonely.' },
    },
  },
};
