import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { CHAPTER_GROUPS } from '../game/chapterGroups';
import type { SectionId } from '../game/levels';
import { LookIcon, Star } from './icons';
import { PaperDialog } from './PaperDialog';

export interface Chapter {
  id: SectionId;
  label: string;
  stars: number;
  of: number;
  /** The numbers of its first and its last level. */
  from: number;
  to: number;
}

interface Props {
  /** In the order of the barn. */
  chapters: Chapter[];
  current: SectionId;
  /** Off for a brand-new player, who would only see a row of zeros. */
  tallies: boolean;
  onPick: (id: SectionId) => void;
}

/** The beam over the stalls: a step to the chapter on either side, and all of them on one sheet. It sticks to the top of the screen. */
export function ChapterBar({ chapters, current, tallies, onPick }: Props) {
  const bar = useRef<HTMLElement>(null);
  const all = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const at = chapters.findIndex((c) => c.id === current);

  // Everything under the bar needs to know its height to stay clear of it (see barn.css).
  useLayoutEffect(() => {
    const el = bar.current!;
    const wall = el.parentElement!;
    const measure = () => wall.style.setProperty('--bar', `${el.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const step = (way: 'prev' | 'next') => {
    const to = chapters[way === 'prev' ? at - 1 : at + 1];
    const word = way === 'prev' ? 'Previous' : 'Next';
    return (
      // Not `disabled`, which would drop the keyboard focus at either end.
      <button
        className={`chapter chapter-${way}`}
        aria-disabled={!to}
        aria-label={to ? `${word} chapter: ${to.label}` : `No ${word.toLowerCase()} chapter`}
        onClick={() => to && onPick(to.id)}
      >
        <LookIcon />
        {to && <span className={/\w{9}/.test(to.label) ? 'chapter-name-long' : undefined}>{to.label}</span>}
      </button>
    );
  };

  return (
    <nav className="chapters" ref={bar} aria-label="Chapters">
      {step('prev')}
      <button className="chapter chapters-all" ref={all} aria-haspopup="dialog" aria-label={`All chapters. This is ${at + 1} of ${chapters.length}`} onClick={() => setOpen(true)}>
        <span>
          <span className="chapters-all-word">All </span>
          <span className="chapters-word">chapters</span>
        </span>
        <span className="chapter-place">
          {at + 1} of {chapters.length}
        </span>
      </button>
      {step('next')}
      <p className="hidden-text" role="status">
        {chapters[at].label}, chapter {at + 1} of {chapters.length}
      </p>
      {open && (
        <PaperDialog title="All chapters" className="chapter-sheet" from={all} onClose={() => setOpen(false)}>
          <Overview
            chapters={chapters}
            current={current}
            tallies={tallies}
            onPick={(id, dialog) => {
              onPick(id);
              dialog.close();
            }}
          />
        </PaperDialog>
      )}
    </nav>
  );
}

function Overview({ chapters, current, tallies, onPick }: Omit<Props, 'onPick'> & { onPick: (id: SectionId, dialog: HTMLDialogElement) => void }) {
  const here = useRef<HTMLButtonElement>(null);
  const groups = CHAPTER_GROUPS.map((g) => ({ label: g.label, chapters: chapters.filter((c) => g.ids.includes(c.id)) })).filter((g) => g.chapters.length > 0);

  // The dialog opens first, and puts the focus on its first button. This is the one the player is at.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      here.current?.focus({ preventScroll: true });
      here.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return groups.map((g) => (
    <section className="chapter-group" key={g.label} aria-label={g.label}>
      <h3>{g.label}</h3>
      <ul>
        {g.chapters.map((c) => (
          <li key={c.id}>
            <button
              ref={c.id === current ? here : undefined}
              className="chapter-card"
              aria-current={c.id === current || undefined}
              aria-label={`${c.label}, levels ${c.from} to ${c.to}${tallies ? `, ${c.stars} of ${c.of} stars` : ''}`}
              style={{ '--share': `${(100 * c.stars) / c.of}%` } as CSSProperties}
              onClick={(e) => onPick(c.id, e.currentTarget.closest('dialog')!)}
            >
              <strong>{c.label}</strong>
              <span className="chapter-card-foot">
                {tallies ? (
                  <>
                    <Star on={c.stars === c.of} size={13} />
                    {c.stars}/{c.of}
                  </>
                ) : (
                  `${c.from}–${c.to}`
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  ));
}
