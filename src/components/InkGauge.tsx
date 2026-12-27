import type { CSSProperties, RefObject } from 'react';
import { metresOf } from '../game/drops';
import type { Game } from '../game/engine';
import type { InkLook } from '../game/render/theme';

/** From this share of the pot down, the gauge warns that it is running low. */
const LOW = 0.3;
/** How long the gauge says what a drop of ink has added (s). */
const GAIN = 1.4;

const metres = (n: number) => `${n.toFixed(1)} m`;

/**
 * How much ink is left on a level with an `inkLimit`. Filled in by `gaugeWriter`, never by React. A `shared` pot was filled for
 * more than this attempt, with `limit` metres, and says what a line costs while it is being drawn. Where there are drops of ink on the
 * board, the tube has room for them all from the start.
 */
export function InkGauge({ ref, limit, look, shared }: { ref: RefObject<HTMLDivElement | null>; limit: number; look: InkLook; shared?: boolean }) {
  const colours = { '--ink-fill': look.fill, '--ink-edge': look.edge, '--ink-shine': look.shine?.color ?? 'transparent' };
  return (
    <div className="ink-gauge" ref={ref} data-shared={shared ? limit : undefined} style={colours as CSSProperties}>
      <div className="ink-gauge-meter" role="meter" aria-label="Ink left" aria-valuemin={0} aria-valuemax={limit}>
        <svg className="ink-gauge-pot" width="16" height="17" viewBox="0 0 16 17" aria-hidden>
          <path d="M4.6 1.2h6.8v2.6H4.6zM5.4 3.8h5.2c0 1.7 4.2 2.4 4.2 6v3.4c0 1.7-1 2.6-2.6 2.6H3.8c-1.6 0-2.6-.9-2.6-2.6V9.8c0-3.6 4.2-4.3 4.2-6z" />
        </svg>
        <span className="ink-gauge-tube">
          <span className="ink-gauge-fill" />
        </span>
        <span className="ink-gauge-text">
          <span className="ink-gauge-state" />
          <span className="ink-gauge-amount">{metres(limit)}</span>
        </span>
      </div>
      {/* Read out after each shape. The meter itself changes too often for that. */}
      <p className="hidden-text ink-gauge-news" role="status" />
    </div>
  );
}

/**
 * Keeps the gauge in step with the pot, straight to the DOM like the clock. Call the result every frame;
 * it writes only when something has changed. `refused` is whether a line has just been turned down.
 */
export function gaugeWriter(el: HTMLElement | null, game: Game): (refused: boolean) => void {
  if (!el || game.level.inkLimit === undefined) return () => {};
  const shared = el.dataset.shared !== undefined;
  const limit = shared ? Number(el.dataset.shared) : game.level.inkLimit;
  const find = (name: string) => el.querySelector<HTMLElement>(`.ink-gauge-${name}`)!;
  const meter = find('meter');
  const [fill, state, amount, news] = [find('fill'), find('state'), find('amount'), find('news')];
  news.textContent = '';
  let shown = -1;
  let label = '';
  let shapes = 0;
  /** What was left before the line in progress. */
  let before = game.inkLeft;
  const full = limit + (game.drops?.all ?? 0);
  if (full > limit) meter.setAttribute('aria-valuemax', `${full}`);
  let taken = game.drops?.taken ?? 0;
  return (refused) => {
    const left = game.inkLeft;
    if (!game.stroke) before = left;
    // Mid-line there may be less than a dot's worth to go, but it can still be drawn with.
    const empty = game.stroke ? left === 0 : game.inkOut;
    if (left !== shown) {
      shown = left;
      fill.style.setProperty('--left', `${left / full}`);
    }
    const level = empty ? 'empty' : left <= limit * LOW ? 'low' : 'ok';
    const cost = shared && game.stroke ? `\u2212${(before - left).toFixed(1)}` : '';
    const gain = gained(game);
    const next = `${level}|${cost}${gain}|${metres(left)}`;
    if (next !== label) {
      label = next;
      el.dataset.level = level;
      state.textContent = cost || gain || (level === 'empty' ? 'Empty' : level === 'low' ? 'Low' : '');
      el.classList.toggle('ink-gauge-paying', cost !== '');
      el.classList.toggle('ink-gauge-gaining', gain !== '');
      amount.textContent = metres(left);
      meter.setAttribute('aria-valuenow', left.toFixed(1));
      meter.setAttribute('aria-valuetext', empty ? 'Empty' : `${left.toFixed(1)} ${full > limit ? '' : `of ${limit} `}metres${level === 'low' ? ', running low' : ''}`);
    }
    if (game.shapes.length !== shapes) {
      shapes = game.shapes.length;
      news.textContent = empty ? (game.drops?.left ? 'Out of ink, but there is more on the board.' : 'Out of ink.') : `${left.toFixed(1)} metres of ink left.`;
    }
    if (game.drops && game.drops.taken !== taken) {
      news.textContent = `${metresOf(game.drops.taken - taken)} metres of ink more. ${left.toFixed(1)} metres left.`;
      taken = game.drops.taken;
    }
    el.classList.toggle('ink-gauge-refused', refused && game.inkOut);
  };
}

/** What the drops of the last moment have added, as in "+1.5", or nothing. */
function gained({ drops }: Game): string {
  if (!drops || drops.taken === 0) return '';
  const sum = drops.drops.reduce((n, d) => n + (d.takenAt !== null && drops.time - d.takenAt < GAIN ? d.ink : 0), 0);
  return sum ? `+${metresOf(sum)}` : '';
}
