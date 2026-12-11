/**
 * A dialogue graph as its own pack wrote it: the live graph with every pack's patches (entry rules
 * and nodes spliced in by `registerExpansion`) taken back out. For tests that check a graph against
 * its draft while other packs add lines to the same character.
 */
import type { DialogueGraph } from '../../src/content/dialogue';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';

export function unpatched(graph: DialogueGraph): DialogueGraph {
  const patches = EXPANSION_PACKS.flatMap((p) => p.dialoguePatches ?? []).filter((p) => p.graph === graph.id);
  const rules = new Set(patches.flatMap((p) => p.entry));
  const added = new Set(patches.flatMap((p) => Object.keys(p.nodes)));
  return {
    ...graph,
    entry: graph.entry.filter((r) => !rules.has(r)),
    nodes: Object.fromEntries(Object.entries(graph.nodes).filter(([id]) => !added.has(id))),
  };
}
