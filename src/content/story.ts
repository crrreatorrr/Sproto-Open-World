/**
 * Approved Sproutvale story layer (the dialogue document Ken signed off).
 * Porch lines live on the existing graphs. This file is the rest: inspect notes,
 * boss barks, Nobu, and the north pass. Pure data. Rootdeep is left as shipped.
 */
import type { DialogueGraph } from './dialogue';

/** Once, on aggro or a boss intro. A toast, not a dialogue menu, so a fight is not paused. */
export const BOSS_BARKS: Record<string, { speaker: string; text: string }> = {
  gatekeeper: { speaker: 'The Gatekeeper', text: 'NO KEY. NO EXIT.' },
  big_coin: { speaker: 'Big Coin', text: 'KEEP THE WHEEL STILL.' },
  bramble_colossus: { speaker: 'Bramble Colossus', text: 'GROW. HOLD. DO NOT LEAVE THE ROW.' },
  hollow_giant: { speaker: 'Hollow Giant', text: '…WHERE WAS I GOING?' },
  scrapjaw: { speaker: 'Scrapjaw', text: 'STAY. DIG. SLEEP.' },
  burrowmother: { speaker: 'The Burrowmother', text: 'MINE. THE DARK. THE WALL HAS ROOTS.' },
  skyfire_drake: { speaker: 'Skyfire Drake', text: 'THE SKY IS A LID. I KEEP IT.' },
};

const FIRST_LIGHT = 'The stone is warm, as if a hand has just left it. You have not been here before. You are almost sure.';
const FIRST_LIGHT_DEJA = 'It remembers a hand. You almost remember the hand was yours.';

/** Walk-past notes. A shrine, chest, or object id maps to one line. Not a gate. */
const INSPECT: Record<string, string> = {
  shrine_first_light: FIRST_LIGHT,
  shrine_watchtower: 'From here the valley looks finished. The far north does not.',
  shrine_quarry_gate: 'The stone hums with the gate. It has been opened before. You are almost sure.',
  watchtower_beacon: 'The pan takes the fire as if it has done this every night. The coins at its foot are older than the mud in the river.',
  mill_lens: 'The glass is still warm. It was not watching the mill. It was watching the north.',
  frost_tome: 'The page is cold. Nobody left a name. The lesson is still here.',
  still_cone: 'A cone, standing too still in the rows.',
  relic_mill: 'The spray has not rusted the latch. Someone meant this to last.',
  relic_rootarch: 'The roots have grown around it, not through it, as if they were told to leave a door.',
  relic_beanstalk: 'At the foot of a stalk that should not be this tall. The lid is warmer than the ground.',
  chest_thornwood: 'Tucked where a patrol would not stoop. The staff is lighter than it looks.',
};

/** The line to show the first time `id` is touched, or null when it has no note. */
export function inspectLine(id: string, flags: Readonly<Record<string, number>>): string | null {
  if (id === 'shrine_first_light' && flags['wake.deja']) return FIRST_LIGHT_DEJA;
  return INSPECT[id] ?? null;
}

export const noticeFlag = (id: string) => `notice:${id}`;

/** Nobu (root arch and the north pass) and the pass scene. Call after the other packs. */
export function registerStoryDialogue(d: Record<string, DialogueGraph>): void {
  d.nobu = {
    id: 'nobu',
    entry: [
      { if: [{ not: { flag: 'nobu.met' } }], node: 'greet' },
      { if: [{ flag: 'used:still_cone' }, { not: { flag: 'nobu.cone' } }], node: 'cone' },
      { node: 'door' },
    ],
    nodes: {
      greet: {
        speaker: 'Nobu',
        text: 'You were late. The harvest waited anyway. Come. I know a thin place.',
        do: [{ setFlag: 'nobu.met' }],
        next: 'door',
      },
      door: {
        speaker: 'Nobu',
        text: 'No mark. That is how you know it is a door.',
        choices: [
          { text: 'And the bull in the village?', next: 'bull' },
          { text: 'I will look.' },
        ],
      },
      bull: { speaker: 'Nobu', text: 'Soft ears. I like these. The iron ones can wait.' },
      cone: {
        speaker: 'Nobu',
        text: 'Not a cone. Good. I would have bitten it.',
        do: [{ setFlag: 'nobu.cone' }],
      },
    },
  };

  d.nobu_pass = {
    id: 'nobu_pass',
    entry: [
      { if: [{ flag: 'hub.road.taken' }], node: 'taken' },
      { if: [{ flag: 'wall.opened' }], node: 'beyond' },
      { if: [{ not: { flag: 'nobu.met' } }], node: 'greet' },
      { if: [{ quest: 'q_skyfire', status: 'complete' }, { hasItem: 'totem_seekers_lantern' }], node: 'push' },
      { if: [{ quest: 'q_skyfire', status: 'complete' }, { hasItem: 'rim_moss' }], node: 'push' },
      { if: [{ quest: 'q_skyfire', status: 'complete' }], node: 'shut' },
      { node: 'early' },
    ],
    nodes: {
      greet: {
        speaker: 'Nobu',
        text: 'You were late. The harvest waited anyway. Come. I know a thin place.',
        do: [{ setFlag: 'nobu.met' }],
      },
      early: { speaker: 'Nobu', text: 'They told the valley this was a mountain. It is a wall. The sky is not quiet yet.' },
      shut: {
        speaker: 'Nobu',
        text: 'They told the valley this was a mountain. It is a wall. Smell the salt?',
        next: 'shut_light',
      },
      shut_light: { speaker: 'Nobu', text: 'The way stays shut without a light that shows what you walked past.' },
      push: {
        speaker: 'Nobu',
        text: 'Lantern up. Moss on the stone. Push.',
        choices: [
          { text: 'Push.', do: [{ setFlag: 'wall.opened' }, { give: 'rim_moss' }], next: 'moss' },
          { text: 'Leave it.' },
        ],
      },
      moss: { speaker: 'Nobu', text: 'It only greens when the valley is behind you.', next: 'beyond' },
      beyond: {
        speaker: 'Nobu',
        text: 'Not a field. Salt. Lamps. A friend of yours pours there, I think. We are not done walking.',
        choices: [
          { text: 'Walk on.', do: [{ setFlag: 'hub.road.taken' }], next: 'taken' },
          { text: 'Turn back.' },
        ],
      },
      taken: { speaker: 'Nobu', text: 'The road of salt is still open. We are not done walking.' },
    },
  };

  const elder = d.elder_pepe;
  const at = elder.entry.findIndex((r) => r.node === 'a12_after');
  if (at >= 0) {
    elder.entry.splice(
      at, 0,
      { if: [{ flag: 'hub.road.taken' }], node: 'wall_taken' },
      { if: [{ flag: 'wall.go' }, { not: { flag: 'hub.road.taken' } }], node: 'wall_remind' },
      { if: [{ flag: 'wall.stay' }, { not: { flag: 'wall.go' } }], node: 'wall_home' },
      { if: [{ quest: 'q_skyfire', status: 'complete' }, { not: { flag: 'wall.stay' } }, { not: { flag: 'wall.go' } }], node: 'a12_fork' },
    );
  }
  Object.assign(elder.nodes, {
    a12_fork: {
      speaker: 'Elder Pepe',
      text: 'Blue sky, full barns and no smoke. Best harvest I can remember.',
      do: [{ setFlag: 'wall.offered' }],
      choices: [
        { text: 'Stay. The valley is enough.', do: [{ setFlag: 'wall.stay' }], next: 'wall_stay' },
        { text: "You can't remember another because they were the same.", do: [{ setFlag: 'wall.go' }], next: 'wall_go' },
        { text: 'The north pass is open. I have to see.', do: [{ setFlag: 'wall.go' }], next: 'wall_go' },
      ],
    },
    wall_stay: { speaker: 'Elder Pepe', text: 'Good. Sit by the hearth. There will be pie, and another morning, and I will be glad of both.' },
    wall_go: { speaker: 'Elder Pepe', text: "Don't say that on the porch. If you must walk, walk with the hound. He has been watching the cliffs since you first slept." },
    wall_home: {
      speaker: 'Elder Pepe',
      text: 'The hearth is warm. There will be pie, and another morning.',
      choices: [
        { text: 'The north pass is open. I have to see.', do: [{ setFlag: 'wall.go' }], next: 'wall_go' },
        { text: 'I will sit.' },
      ],
    },
    wall_remind: { speaker: 'Elder Pepe', text: 'The hound is still at the cliffs. The pass will wait for you.' },
    wall_taken: { speaker: 'Elder Pepe', text: 'Blue sky, full barns and no smoke. The north is quieter than it was.' },
  });
}
