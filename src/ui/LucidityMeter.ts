import { LUCIDITY_START } from '../content/dream';
import './lucidity.css';

/** At or under this share the meter pulses: the dream is about to end. */
const LOW = 0.2;

/**
 * The lucidity meter (`ui_lucidity_meter`, expansion plan §4.1): how much of the dream is left.
 * Shown only while the local player dreams; it writes to the DOM only when the value moves.
 */
export class LucidityMeter {
  readonly root = document.createElement('div');
  private readonly fill = document.createElement('div');
  private shown = -1;
  /**
   * The most this dream has held: a full meter. A dream starts full, at 100 or, after Act One's
   * "Holding On", at 130 (content/dream.ts maxLucidity), so the first reading of a dream sets it.
   */
  private full = LUCIDITY_START;

  constructor() {
    this.root.className = 'lucidity-meter';
    this.root.id = 'ui_lucidity_meter';
    this.root.setAttribute('role', 'meter');
    this.root.setAttribute('aria-label', 'Lucidity');
    this.root.setAttribute('aria-valuemin', '0');
    this.root.setAttribute('aria-valuemax', String(LUCIDITY_START));
    const label = document.createElement('span');
    label.textContent = 'Lucidity';
    const bar = document.createElement('div');
    bar.className = 'bar';
    this.fill.className = 'fill';
    bar.append(this.fill);
    this.root.append(label, bar);
  }

  /** Lucidity now, or null when awake (the meter hides). */
  update(lucidity: number | null): void {
    this.root.classList.toggle('active', lucidity !== null);
    if (lucidity === null) {
      this.shown = -1;
      if (this.full !== LUCIDITY_START) this.root.setAttribute('aria-valuemax', String(LUCIDITY_START));
      this.full = LUCIDITY_START;
      return;
    }
    if (lucidity > this.full) {
      this.full = lucidity;
      this.root.setAttribute('aria-valuemax', String(Math.round(lucidity)));
    }
    const share = Math.max(0, Math.min(1, lucidity / this.full));
    const rounded = Math.round(share * 200) / 200;
    if (rounded === this.shown) return;
    this.shown = rounded;
    this.fill.style.transform = `scaleX(${rounded.toFixed(3)})`;
    this.root.classList.toggle('low', share <= LOW);
    this.root.setAttribute('aria-valuenow', String(Math.round(lucidity)));
  }
}
