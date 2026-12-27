import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { CHAPTER_GROUPS } from '../game/chapterGroups';
import type { SectionId } from '../game/levels';
import { FindLevel, type Findable } from './FindLevel';
import { GoldenEggIcon, LookIcon, Star } from './icons';
import { PaperDialog } from './PaperDialog';

export interface Chapter {
  id: SectionId;
  label: string;
  stars: number;
  of: number;
  /** The numbers of its first and its last level. */
  from: number;
  to: number;
  /** What has become of its golden egg. */
  egg?: 'found' | 'hidden' | null;
}

interface Props extends Findable {
  /** In the order of the barn. */
  chapters: Chapter[];
  /** Null if what is under the bar is no chapter, but the favourites or nothing at all. */
  current: SectionId | null;
  /** Off for a brand-new player, who would only see a row of zeros. */
  tallies: boolean;
  onPick: (id: SectionId) => void;
}

/** The beam over the stalls: a step to the chapter on either side, and all of them on one sheet. It sticks to the top of the screen. */
export function ChapterBar({ chapters, current, tallies, onPick, onFind, levels, progress }: Props) {
  const bar = useRef<HTMLElement>(null);
  const all = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<'all' | 'find' | null>(null);
  /** The level somebody chose from what they found. The barn goes there once the sheet has gone. */
  const chosen = useRef<number | null>(null);
  const here = useRef<HTMLButtonElement>(null);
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

  useEffect(() => {
    if (open || chosen.current === null) return;
    onFind(chosen.current);
    chosen.current = null;
  }, [open, onFind]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      // Firefox has a search of its own on this key.
      e.preventDefault();
      setOpen('find');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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

  const pick = (id: SectionId, dialog: HTMLDialogElement) => {
    onPick(id);
    dialog.close();
  };

  return (
    <nav className={current ? 'chapters' : 'chapters chapters-alone'} ref={bar} aria-label="Chapters">
      {current && step('prev')}
      <button
        className="chapter chapters-all"
        ref={all}
        aria-haspopup="dialog"
        aria-keyshortcuts="/"
        aria-label={`All chapters, or find a level.${current ? ` This is ${at + 1} of ${chapters.length}` : ''}`}
        title="All chapters, or find a level (/)"
        onClick={() => setOpen('all')}
      >
        <span>
          <span className="chapters-all-word">All </span>
          <span className="chapters-word">chapters</span>
        </span>
        {current && (
          <span className="chapter-place">
            {at + 1} of {chapters.length}
          </span>
        )}
      </button>
      {current && step('next')}
      <p className="hidden-text" role="status">
        {current && `${chapters[at].label}, chapter ${at + 1} of ${chapters.length}`}
      </p>
      {open && (
        <PaperDialog title="All chapters" className="chapter-sheet" from={all} onClose={() => setOpen(null)}>
          <FindLevel
            levels={levels}
            progress={progress}
            tallies={tallies}
            start={open === 'all' ? here : null}
            onChapter={pick}
            onLevel={(index, dialog) => {
              chosen.current = index;
              dialog.close();
            }}
          >
            <Overview chapters={chapters} current={current} tallies={tallies} here={here} onPick={pick} />
          </FindLevel>
        </PaperDialog>
      )}
    </nav>
  );
}

interface OverviewProps extends Pick<Props, 'chapters' | 'current' | 'tallies'> {
  /** The chapter the player is at, or else the first. */
  here: RefObject<HTMLButtonElement | null>;
  onPick: (id: SectionId, dialog: HTMLDialogElement) => void;
}

function Overview({ chapters, current, tallies, here, onPick }: OverviewProps) {
  const groups = CHAPTER_GROUPS.map((g) => ({ label: g.label, chapters: chapters.filter((c) => g.ids.includes(c.id)) })).filter((g) => g.chapters.length > 0);
  const start = current ?? groups[0]?.chapters[0].id;

  return groups.map((g) => (
    <section className="chapter-group" key={g.label} aria-label={g.label}>
      <h3>{g.label}</h3>
      <ul>
        {g.chapters.map((c) => (
          <li key={c.id}>
            <button
              ref={c.id === start ? here : undefined}
              className="chapter-card"
              aria-current={c.id === current || undefined}
              aria-label={`${c.label}, levels ${c.from} to ${c.to}${tallies ? `, ${c.stars} of ${c.of} stars` : ''}${c.egg === 'found' ? ', golden egg found' : ''}`}
              style={{ '--share': `${(100 * c.stars) / c.of}%` } as CSSProperties}
              onClick={(e) => onPick(c.id, e.currentTarget.closest('dialog')!)}
            >
              <strong>{c.label}</strong>
              <span className="chapter-card-foot">
                {tallies ? (
                  <>
                    <Star on={c.stars === c.of} size={13} />
                    {c.stars}/{c.of}
                    {c.egg === 'found' && <GoldenEggIcon size={14} />}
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
