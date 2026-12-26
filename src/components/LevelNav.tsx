import { useEffect, useRef, useState } from 'react';
import type { Neighbour, Way } from '../game/neighbours';
import { LockIcon } from './icons';

interface Props {
  /** What is on either side: of a level in the barn, or of a stop on the journey. */
  find: (way: Way) => Neighbour;
  /** How many there are in all. */
  count: number;
  onGo: (index: number) => void;
}

/** The arrow that had the focus when it was used. The next level is a new screen, and puts it back there. */
let focused: Way | null = null;

const KEY: Record<Way, string> = { prev: '[', next: ']' };

/** Two arrow boards, as on a signpost, with the numbers of the levels they lead to. */
export function LevelNav({ find, count, onGo }: Props) {
  const arrows = useRef<Partial<Record<Way, HTMLButtonElement | null>>>({});

  const go = (way: Way) => {
    const { index: to, open } = find(way);
    if (!open) return;
    focused = document.activeElement === arrows.current[way] ? way : null;
    onGo(to);
  };

  useEffect(() => {
    if (focused) arrows.current[focused]?.focus({ preventScroll: true });
    focused = null;
  }, []);

  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const way = e.key === KEY.prev ? 'prev' : e.key === KEY.next ? 'next' : null;
      // On some keyboards brackets take Alt or AltGr, and AltGr counts as Ctrl too. Cmd+[ is the browser's own.
      if (!way || e.repeat || e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph'))) return;
      latest.current(way);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <nav className="level-nav" aria-label="Neighbouring levels">
      {(['prev', 'next'] as const).map((way) => {
        const { index: to, open, label } = find(way);
        const exists = to >= 0 && to < count;
        return (
          <button
            key={way}
            ref={(el) => {
              arrows.current[way] = el;
            }}
            className={`arrow-board arrow-${way}`}
            // Not `disabled`, which would drop the keyboard focus on the way through the levels.
            aria-disabled={!open}
            aria-label={label}
            title={open ? `${label} (${KEY[way]})` : label}
            onClick={() => go(way)}
          >
            <svg viewBox="0 0 44 32" aria-hidden>
              <path d="M3 4h25l13 12-13 12H3z" />
            </svg>
            {exists && (open ? <span>{to + 1}</span> : <LockIcon />)}
          </button>
        );
      })}
    </nav>
  );
}

/** Tells screen readers which level they are on now. It stays put while the levels change around it. */
export function LevelNews({ now }: { now: string }) {
  const told = useRef(now);
  const [news, setNews] = useState('');
  useEffect(() => {
    if (told.current === now) return;
    told.current = now;
    setNews(now);
  }, [now]);
  return (
    <p className="hidden-text" role="status">
      {news}
    </p>
  );
}
