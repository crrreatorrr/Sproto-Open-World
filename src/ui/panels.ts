/**
 * Full-screen panels for the cases the plan says must be handled (§2.9): a loading veil, a fatal
 * error with Retry, and the "restoring graphics" veil after a lost WebGL context.
 */
export class Panels {
  private readonly veil: HTMLElement;
  private readonly veilText: HTMLElement;
  private readonly error: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly errorText: HTMLElement;
  private readonly errorButton: HTMLButtonElement;
  private readonly buttons: HTMLElement;
  private actions: { button: HTMLButtonElement; run: () => void }[] = [];
  private focus = 0;
  /** The loading veil's text, or null when it is down. */
  private loadVeil: string | null = null;
  /** The lost-context veil, kept apart so its end never lifts a loading veil (or an error) under it. */
  private graphicsVeil = false;
  /** Bumped by each error panel shown, so its owner can take down only its own. */
  private errorId = 0;

  constructor(host: HTMLElement) {
    this.veil = document.createElement('div');
    this.veil.className = 'veil';
    // A screen reader is told what loads, and of an error at once (QA EDGE-11).
    this.veil.setAttribute('role', 'status');
    this.veil.setAttribute('aria-live', 'polite');
    this.veilText = document.createElement('p');
    this.veil.append(Object.assign(document.createElement('div'), { className: 'spinner' }), this.veilText);
    this.error = document.createElement('div');
    this.error.className = 'error-panel';
    this.error.setAttribute('role', 'alertdialog');
    this.error.setAttribute('aria-modal', 'true');
    this.error.setAttribute('aria-labelledby', 'error-panel-title');
    this.error.setAttribute('aria-describedby', 'error-panel-text');
    this.errorText = document.createElement('p');
    this.errorText.id = 'error-panel-text';
    this.errorButton = this.makeButton();
    this.buttons = document.createElement('div');
    this.buttons.className = 'error-actions';
    this.heading = document.createElement('h2');
    this.heading.id = 'error-panel-title';
    this.error.append(this.heading, this.errorText, this.buttons);
    host.append(this.veil, this.error);
    window.addEventListener('keydown', (e) => this.onKey(e), { capture: true });
  }

  /** While true something covers the error panel (the feedback window): it takes no keys. */
  blocked: (() => boolean) | null = null;

  /** The keyboard on the error panel: arrows or WASD move between the actions, Enter or Space confirms. */
  private onKey(e: KeyboardEvent): void {
    // The press that a menu has just used (MenuNav, before this) can have brought the panel up: it answers nothing here.
    if (!this.errorOpen || e.defaultPrevented || this.blocked?.()) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'KeyA':
      case 'KeyW':
        if (!e.repeat) this.move(-1);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
      case 'KeyD':
      case 'KeyS':
        if (!e.repeat) this.move(1);
        break;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (!e.repeat) this.confirmError();
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  showVeil(text: string): void {
    this.loadVeil = text;
    this.drawVeil();
  }

  hideVeil(): void {
    this.loadVeil = null;
    this.drawVeil();
  }

  /** The "Restoring graphics…" veil of a lost WebGL context, over any loading veil. */
  setGraphicsVeil(on: boolean): void {
    this.graphicsVeil = on;
    this.drawVeil();
  }

  get veilOpen(): boolean {
    return this.graphicsVeil || this.loadVeil !== null;
  }

  private drawVeil(): void {
    const text = this.graphicsVeil ? 'Restoring graphics…' : this.loadVeil;
    if (text !== null) this.veil.classList.add('active');
    else this.veil.classList.remove('active');
    // After it shows (a live region speaks only what changes while it is up), and emptied when it goes.
    if (this.veilText.textContent !== (text ?? '')) this.veilText.textContent = text ?? '';
  }

  get errorOpen(): boolean {
    return this.error.classList.contains('active');
  }

  /** Returns the panel's id, for `hideError(id)`. */
  showError(text: string, action: string, onAction: () => void): number {
    return this.showChoice(text, [{ label: action, run: onAction }]);
  }

  /**
   * The error panel with several actions (the cell-load timeout's Retry / Return to start). The
   * pad's D-pad or stick moves between them (App calls `move`), A confirms. A question after which
   * nothing is wrong brings its own `heading`.
   */
  showChoice(text: string, actions: { label: string; run: () => void }[], heading = 'Something went wrong'): number {
    this.hideVeil();
    this.heading.textContent = heading;
    this.errorText.textContent = text;
    this.buttons.replaceChildren();
    this.actions = actions.map((a, i) => {
      const button = i === 0 ? this.errorButton : this.makeButton();
      button.textContent = a.label;
      this.buttons.append(button);
      return { button, run: a.run };
    });
    this.error.classList.add('active');
    this.setFocus(0);
    return ++this.errorId;
  }

  /** Move the focus between the panel's actions. */
  move(dir: -1 | 1): void {
    if (this.actions.length > 1) this.setFocus((this.focus + dir + this.actions.length) % this.actions.length);
  }

  /** The focused action's label (QA). */
  get focusedAction(): string | null {
    return this.errorOpen ? (this.actions[this.focus]?.button.textContent ?? null) : null;
  }

  private setFocus(i: number): void {
    this.focus = i;
    this.actions.forEach((a, k) => a.button.classList.toggle('focused', k === i));
    this.actions[i]?.button.focus();
  }

  private makeButton(): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = 'btn';
    b.dataset.nav = '';
    b.addEventListener('click', () => this.actions.find((a) => a.button === b)?.run());
    b.addEventListener('mouseenter', () => {
      const i = this.actions.findIndex((a) => a.button === b);
      if (i >= 0) this.setFocus(i);
    });
    return b;
  }

  /** Take the error panel down; with an id, only if that panel is still the one up. */
  hideError(id?: number): void {
    if (id !== undefined && id !== this.errorId) return;
    this.error.classList.remove('active');
  }

  /** Pad A / Enter on the error panel. */
  confirmError(): void {
    if (this.errorOpen) this.actions[this.focus]?.run();
  }
}
