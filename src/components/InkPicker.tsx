import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { INK_CHOICES } from '../game/inks';
import { lessMotion } from '../game/motion';
import type { InkChoice } from '../game/types';
import { InkChip, InkSwatch } from './InkChip';
import { moreAt, potKey, potLayout, scrollToPot, type PotLayout, type StripView } from './inkPots';

interface Props {
  inks: readonly InkChoice[];
  picked: InkChoice;
  onPick: (ink: InkChoice) => void;
  /** Once the attempt is over there is nothing left to draw. */
  disabled: boolean;
}

/** Tells two layouts apart, as far as the page can show the difference. */
const keyOf = (l: PotLayout) => (l.kind === 'rows' ? `rows ${l.columns}` : l.kind === 'strip' ? `strip ${l.pot.toFixed(1)}` : 'row');

const viewOf = (el: HTMLElement): StripView => ({ left: el.scrollLeft, width: el.clientWidth, total: el.scrollWidth });

/** The pots of ink on levels with a choice, and what the picked one does. */
export function InkPicker({ inks, picked, onPick, disabled }: Props) {
  const pots = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<PotLayout>({ kind: 'row' });

  // A number key can move the pick while a pot has the focus; the focus should go along. Bringing it into view is done below.
  useEffect(() => {
    if (pots.current?.contains(document.activeElement)) pots.current.querySelector<HTMLInputElement>(':checked')?.focus({ preventScroll: true });
  }, [picked]);

  // How they are laid out follows from the room there is. The stylesheet says how many rows there is height for.
  const cramped = useRef(false);
  const measure = () => {
    const el = pots.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const rows = cramped.current ? 1 : Number(style.getPropertyValue('--ink-rows')) || 1;
    const next = potLayout(inks.length, el.clientWidth, parseFloat(style.columnGap) || 0, rows);
    setLayout((was) => (keyOf(was) === keyOf(next) ? was : next));
  };
  useLayoutEffect(() => {
    const again = () => {
      cramped.current = false;
      measure();
    };
    again();
    const watch = new ResizeObserver(measure);
    watch.observe(pots.current!);
    // Turning the phone can change the rows without changing the width.
    window.addEventListener('resize', again);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', again);
    };
  }, [inks.length]);

  // On a phone on its side, a second row can push the buttons under it off the screen. Then it is a strip there too,
  // until the window changes: whatever else comes and goes beside the board, the pots don't jump back and forth.
  useLayoutEffect(() => {
    const page = pots.current?.closest('main');
    if (layout.kind !== 'rows' || !page || page.scrollHeight <= page.clientHeight + 1) return;
    cramped.current = true;
    measure();
  });

  /** Marks the ends of the strip that have more pots beyond them. Straight to the DOM: it changes as it scrolls. */
  const markEnds = () => {
    const [box, el] = [pots.current, strip.current];
    if (!box || !el) return;
    const { start, end } = layout.kind === 'strip' ? moreAt(viewOf(el)) : { start: false, end: false };
    const more = `${start ? 'start' : ''}${start && end ? ' ' : ''}${end ? 'end' : ''}`;
    if (more !== (box.dataset.more ?? '')) box.dataset.more = more;
  };

  // The picked pot stays in sight, whatever picked it: a tap on the half at the edge, a number key, undo.
  const scrolled = useRef(false);
  useLayoutEffect(() => {
    const el = strip.current;
    const pot = el?.children[inks.indexOf(picked)] as HTMLElement | undefined;
    if (el && pot && layout.kind === 'strip') {
      const to = scrollToPot({ left: pot.offsetLeft, width: pot.offsetWidth }, viewOf(el), pot.offsetWidth / 2);
      if (Math.abs(to - el.scrollLeft) > 0.5) el.scrollTo({ left: to, behavior: scrolled.current && !lessMotion() ? 'smooth' : 'auto' });
      scrolled.current = true;
    }
    markEnds();
    // Not on every render: a player who has scrolled away to look at the others is left there.
  }, [picked, layout, inks]);

  const vars = layout.kind === 'strip' ? { '--pot': `${layout.pot.toFixed(1)}px` } : layout.kind === 'rows' ? { '--pot-columns': layout.columns } : undefined;
  return (
    <>
      <div className="ink-pots" role="radiogroup" aria-label="Ink for the next shape" ref={pots} data-layout={layout.kind} style={vars as CSSProperties}>
        <div
          className="ink-strip"
          ref={strip}
          onScroll={markEnds}
          // A mouse wheel only turns one way, and there is nothing here for it to scroll up or down.
          onWheel={(e) => {
            if (layout.kind === 'strip' && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {inks.map((ink, i) => {
            const { label, blurb } = INK_CHOICES[ink];
            return (
              <label key={ink} className="ink-pot" title={`${label} (${potKey(i)})`}>
                <input
                  type="radio"
                  name="ink"
                  checked={ink === picked}
                  onChange={() => onPick(ink)}
                  disabled={disabled}
                  aria-label={`${label}: ${blurb}`}
                />
                <InkSwatch ink={ink} />
                <span className="ink-pot-name" aria-hidden>
                  {label.replace(/(ing)? ink$/, '')}
                </span>
                <kbd aria-hidden>{potKey(i)}</kbd>
              </label>
            );
          })}
        </div>
      </div>
      <InkChip ink={picked} />
    </>
  );
}
