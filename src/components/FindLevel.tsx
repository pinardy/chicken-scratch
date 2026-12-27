import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { findLevels, indexLevels, plain } from '../game/findLevel';
import { SECTIONS, sectionOf, type SectionId } from '../game/levels';
import { isUnlocked, type Progress } from '../game/storage';
import type { LevelDef } from '../game/types';
import { HeartIcon, useFavourites } from './Heart';
import { Mascot } from './Hen';
import { ClearIcon, FindIcon, LockIcon, Stars } from './icons';

export interface Findable {
  levels: LevelDef[];
  progress: Progress;
  /** To the stall of this level. */
  onFind: (index: number) => void;
}

interface Props extends Omit<Findable, 'onFind'> {
  /** Off for a brand-new player, as on the chapters. */
  tallies: boolean;
  /** What has the focus when the sheet opens. The field, if null, for whoever pressed the key for it. */
  start: RefObject<HTMLElement | null> | null;
  onLevel: (index: number, dialog: HTMLDialogElement) => void;
  onChapter: (id: SectionId, dialog: HTMLDialogElement) => void;
  /** What is on the sheet for as long as nothing is typed. */
  children: ReactNode;
}

/** More than this is no help to anybody. */
const MOST = 50;

/** With a finger the keys are on the screen, over half of what was found, and Enter is how they are put away. */
const byTouch = () => matchMedia('(pointer: coarse)').matches;

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** A field at the top of a sheet, and what it finds in the place of what else is there. */
export function FindLevel({ levels, progress, tallies, start, onLevel, onChapter, children }: Props) {
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const index = useMemo(() => indexLevels(levels), [levels]);
  const found = useMemo(() => findLevels(index, query), [index, query]);
  const favourites = useFavourites();
  const sheet = () => field.current!.closest('dialog')!;
  const finding = plain(query) !== '';

  const search = (next: string) => {
    // The sheet stays as tall as it was, or the field would move about with every letter.
    sheet().style.height = next ? sheet().style.height || `${sheet().offsetHeight}px` : '';
    setQuery(next);
  };

  // The best match is at the top, so that is what should be in view.
  useLayoutEffect(() => {
    const el = sheet();
    el.scrollTop = Math.min(el.scrollTop, el.querySelector('h2')!.offsetHeight);
  }, [query]);

  useLayoutEffect(() => {
    // A dialog focuses its first control as it opens, unless another one asks for it. The field must not have it even
    // for a moment, or a phone's keyboard jumps up.
    (start ?? field).current?.setAttribute('autofocus', '');
    const frame = requestAnimationFrame(() => {
      if (!start) return field.current?.focus();
      start.current?.focus({ preventScroll: true });
      start.current?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
    // Only on the way in.
  }, []);

  // The keys on a phone's screen lie over the page instead of making it smaller. The sheet keeps out from under them.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const el = sheet();
    const fit = () => {
      // Zooming in makes it smaller, too.
      const covered = view.scale < 1.05 && view.height < document.documentElement.clientHeight * 0.8;
      el.toggleAttribute('data-squeezed', covered);
      el.style.setProperty('--seen', `${view.height}px`);
    };
    fit();
    view.addEventListener('resize', fit);
    return () => view.removeEventListener('resize', fit);
  }, []);

  const onKey = (e: KeyboardEvent) => {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const input = field.current!;
    const inField = document.activeElement === input;
    const rows = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape' && query) {
      // The dialog would take it as well.
      e.preventDefault();
      search('');
      input.focus();
    } else if (e.key === 'ArrowDown' && rows.length) {
      e.preventDefault();
      rows[Math.min(at + 1, rows.length - 1)].focus();
    } else if (e.key === 'ArrowUp' && at >= 0) {
      e.preventDefault();
      (rows[at - 1] ?? input).focus();
    } else if (e.key === 'Enter' && inField) {
      e.preventDefault();
      if (byTouch()) rows[0]?.focus();
      else rows[0]?.click();
    } else if (e.key === '/' && !inField) {
      e.preventDefault();
      input.focus();
    } else if (e.key.length === 1 && e.key !== ' ' && !inField) {
      // No letter does anything else here, so it goes on the end of what was typed.
      input.focus();
    }
  };
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    // A sheet keeps keys from everything under the window (see modal.ts), so they are caught where it catches them.
    const listen = (e: KeyboardEvent) => latest.current(e);
    window.addEventListener('keydown', listen, true);
    return () => window.removeEventListener('keydown', listen, true);
  }, []);

  const chapters = found.filter((f) => f.kind === 'chapter').length;
  const hits = found.length - chapters;
  const labelOf = (level: LevelDef) => SECTIONS.find((s) => s.id === sectionOf(level))!.label;

  return (
    <>
      <div className="find-field" role="search">
        <FindIcon />
        <input
          ref={field}
          type="search"
          aria-label="Find a level, by its name, its number or its chapter"
          placeholder="Find a level"
          value={query}
          onChange={(e) => search(e.target.value)}
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        {query && (
          <button
            type="button"
            className="find-clear"
            aria-label="Clear"
            onClick={() => {
              search('');
              field.current!.focus();
            }}
          >
            <ClearIcon />
          </button>
        )}
      </div>
      <p className="hidden-text" role="status">
        {finding && (found.length ? [hits && count(hits, 'level'), chapters && count(chapters, 'chapter')].filter(Boolean).join(' and ') : 'Nothing found')}
      </p>

      {!finding && children}

      {finding && found.length > 0 && (
        <div className="finds">
          <ul ref={list} aria-label="Found">
            {found.slice(0, MOST).map((f) => {
              if (f.kind === 'chapter') {
                return (
                  <li key={f.id}>
                    <button type="button" className="find find-chapter" onClick={() => onChapter(f.id, sheet())}>
                      <span className="find-num">
                        <BarnDoor />
                      </span>
                      <span className="find-name">
                        <strong>{f.label}</strong>
                        <span>The whole chapter, {count(f.count, 'level')}</span>
                      </span>
                    </button>
                  </li>
                );
              }
              const level = levels[f.index];
              const best = progress[level.id];
              const open = isUnlocked(f.index, levels, progress);
              const loved = favourites.has(level.id);
              return (
                <li key={level.id}>
                  <button
                    type="button"
                    className={`find${open ? '' : ' find-locked'}`}
                    aria-label={`Level ${f.index + 1}, ${level.title}, ${labelOf(level)}${best ? `, ${best.stars} of 3 stars` : open ? ', not solved yet' : ', locked'}${loved ? ', favourite' : ''}`}
                    onClick={() => onLevel(f.index, sheet())}
                  >
                    <span className="find-num">{f.index + 1}</span>
                    <span className="find-name">
                      <strong>
                        {level.title}
                        {loved && <HeartIcon on size={14} />}
                      </strong>
                      <span>{labelOf(level)}</span>
                    </span>
                    {open ? (
                      tallies && <Stars count={best?.stars ?? 0} size={15} />
                    ) : (
                      <span className="find-lock">
                        <LockIcon />
                        Locked
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {found.length > MOST && <p>And {found.length - MOST} more. Another letter or two will narrow it down.</p>}
        </div>
      )}

      {finding && found.length === 0 && (
        <div className="find-none">
          <Mascot />
          <p>
            <strong>Nothing by that name</strong>
            Even a hen loses an egg sometimes. Try just one word of the name, or a number from 1 to {levels.length}.
          </p>
        </div>
      )}
    </>
  );
}

/** Stands for a whole chapter, where a level has its number. */
const BarnDoor = () => (
  <svg width="22" height="22" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M2.5 8.5 10 2.5l7.5 6v9h-15z" />
    <path d="M6.5 17.5v-6h7v6M6.5 11.5l7 6m0-6-7 6" />
  </svg>
);
