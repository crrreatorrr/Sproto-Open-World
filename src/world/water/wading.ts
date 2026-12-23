/**
 * What the water engine tells the rest of the game about the local player in the water. It is its own file
 * so that whoever reads it pulls in none of the water's code.
 */
export const wading = {
  /** How deep their feet are in it now (m; 0 on dry land): a step in a stream sounds like one. */
  depth: 0,
  /**
   * How far under where the sim has them the player is drawn (m). The sim's fountains are solid right across,
   * a hand's breadth over the water, so without this they would walk on it.
   */
  sunk: 0,
  /** The same for the bull. */
  bull: 0,
};

export function dryFeet(): void {
  wading.depth = wading.sunk = wading.bull = 0;
}
