/** What the splash says when the game could not start (main.ts): what to do about it, by what went wrong. */
export function bootFailure(err: unknown): string {
  const message = (err instanceof Error ? err.message : String(err)).replace(/[.\s]+$/, '');
  if (/webgl/i.test(message)) {
    return "The game could not start: this browser can't draw 3D graphics (WebGL). Turn on hardware acceleration in its settings, update it, or try another browser.";
  }
  return `The game could not load: ${message}. Check your connection and reload.`;
}
