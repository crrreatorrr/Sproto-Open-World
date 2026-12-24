/** A long browser test in parts that run side by side, as CI does with camps.mjs (parts.test.ts covers this). */

/** `--part 2/3` among a script's arguments, as [2, 3]. Without it [1, 1], which is everything. A wrong value throws. */
export function partArg(args) {
  const given = args.flatMap((a, i) => (a.startsWith('--part') ? [`${a} ${args[i + 1] ?? ''}`] : []));
  if (!given.length) return [1, 1];
  const m = given.length === 1 ? /^--part (\d+)\/(\d+)$/.exec(given[0]) : null;
  const part = Number(m?.[1]), parts = Number(m?.[2]);
  if (!(part >= 1 && part <= parts)) throw new Error(`one --part such as "--part 2/3" is allowed, not "${given.join(' ').trim()}"`);
  return [part, parts];
}

/** One part of a list: neighbours stay together and in order, and the parts are as even as they can be. */
export function partOf(list, part, parts) {
  const start = (n) => Math.floor((list.length * n) / parts);
  return list.slice(start(part - 1), start(part));
}
