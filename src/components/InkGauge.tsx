import type { CSSProperties, RefObject } from 'react';
import type { Game } from '../game/engine';
import type { InkLook } from '../game/render/theme';

/** From this share of the pot down, the gauge warns that it is running low. */
const LOW = 0.3;

const metres = (n: number) => `${n.toFixed(1)} m`;

/** How much ink is left on a level with an `inkLimit`. Filled in by `gaugeWriter`, never by React. */
export function InkGauge({ ref, limit, look }: { ref: RefObject<HTMLDivElement | null>; limit: number; look: InkLook }) {
  const colours = { '--ink-fill': look.fill, '--ink-edge': look.edge, '--ink-shine': look.shine?.color ?? 'transparent' };
  return (
    <div className="ink-gauge" ref={ref} style={colours as CSSProperties}>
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
  const limit = game.level.inkLimit;
  if (!el || limit === undefined) return () => {};
  const find = (name: string) => el.querySelector<HTMLElement>(`.ink-gauge-${name}`)!;
  const meter = find('meter');
  const [fill, state, amount, news] = [find('fill'), find('state'), find('amount'), find('news')];
  news.textContent = '';
  let shown = -1;
  let label = '';
  let shapes = 0;
  return (refused) => {
    const left = game.inkLeft;
    // Mid-line there may be less than a dot's worth to go, but it can still be drawn with.
    const empty = game.stroke ? left === 0 : game.inkOut;
    if (left !== shown) {
      shown = left;
      fill.style.setProperty('--left', `${left / limit}`);
    }
    const level = empty ? 'empty' : left <= limit * LOW ? 'low' : 'ok';
    const next = `${level}|${metres(left)}`;
    if (next !== label) {
      label = next;
      el.dataset.level = level;
      state.textContent = level === 'empty' ? 'Empty' : level === 'low' ? 'Low' : '';
      amount.textContent = metres(left);
      meter.setAttribute('aria-valuenow', left.toFixed(1));
      meter.setAttribute('aria-valuetext', empty ? 'Empty' : `${left.toFixed(1)} of ${limit} metres${level === 'low' ? ', running low' : ''}`);
    }
    if (game.shapes.length !== shapes) {
      shapes = game.shapes.length;
      news.textContent = empty ? 'Out of ink.' : `${left.toFixed(1)} metres of ink left.`;
    }
    el.classList.toggle('ink-gauge-refused', refused && game.inkOut);
  };
}
