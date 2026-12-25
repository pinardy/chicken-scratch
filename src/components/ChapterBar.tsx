import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SectionId } from '../game/levels';
import { lessMotion } from '../game/motion';
import { LookIcon, Star } from './icons';

export interface Chapter {
  id: SectionId;
  label: string;
  stars: number;
  of: number;
}

interface Props {
  chapters: Chapter[];
  /** Off for a brand-new player, who would only see a row of zeros. */
  tallies: boolean;
}

/** What the browser fires when players move the page themselves. */
const BY_HAND = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/**
 * The rail over the stalls: one tag per floor of the barn, to jump there. It sticks to the top of the screen, and marks
 * the floor in view. That mark is its own state, so scrolling never renders the stalls again.
 */
export function ChapterBar({ chapters, tallies }: Props) {
  const bar = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  /** All of them at once, under the bar. */
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<SectionId | null>(null);
  /** After a jump the mark stays on what was tapped, also if the page is too short to bring it to the top. */
  const jumped = useRef(false);
  const ids = chapters.map((c) => c.id).join(' ');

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
    const order = ids.split(' ') as SectionId[];
    const started = new Set<string>();
    let atEnd = false;
    const mark = () => {
      if (jumped.current) return;
      setCurrent((atEnd ? order.at(-1) : order.findLast((id) => started.has(`tier-${id}`))) ?? null);
    };
    // The floor in view is the last one whose heading has come up past a line a fifth of the way down the screen.
    const floors = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = e.target.getAttribute('aria-labelledby')!;
          if (e.isIntersecting) started.add(id);
          else started.delete(id);
        }
        mark();
      },
      { root: document, rootMargin: '99999px 0px -80% 0px' },
    );
    for (const id of order) floors.observe(document.getElementById(`tier-${id}`)!.closest('.tier')!);
    // The last floor may be too short to ever get that far up.
    const end = new IntersectionObserver(
      ([e]) => {
        atEnd = e.isIntersecting;
        mark();
      },
      { threshold: 1 },
    );
    end.observe(document.querySelector('.select-foot')!);
    return () => {
      floors.disconnect();
      end.disconnect();
    };
  }, [ids]);

  // Keep the marked tag in sight. Not scrollIntoView, which would move the page as well.
  useEffect(() => {
    const el = rail.current!;
    const tag = el.querySelector<HTMLElement>('[aria-current]');
    if (!tag) return;
    const left = tag.offsetLeft - (el.clientWidth - tag.offsetWidth) / 2;
    el.scrollTo({ left, behavior: lessMotion() ? 'auto' : 'smooth' });
  }, [current, open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => !bar.current!.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      setOpen(false);
      bar.current!.querySelector('button')!.focus();
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('focusin', away);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('focusin', away);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useEffect(() => {
    const release = () => {
      jumped.current = false;
    };
    for (const type of BY_HAND) window.addEventListener(type, release, { passive: true });
    return () => {
      for (const type of BY_HAND) window.removeEventListener(type, release);
    };
  }, []);

  const toggle = () => {
    // The list needs all the room there is under the bar.
    if (!open) window.scrollBy({ top: Math.max(0, bar.current!.getBoundingClientRect().top), behavior: lessMotion() ? 'auto' : 'smooth' });
    setOpen(!open);
  };

  const jump = (id: SectionId) => {
    jumped.current = true;
    setOpen(false);
    setCurrent(id);
    const heading = document.getElementById(`tier-${id}`)!;
    heading.closest('.tier')!.scrollIntoView({ block: 'start', behavior: lessMotion() ? 'auto' : 'smooth' });
    // From here, Tab goes on to the first stall of that floor.
    heading.focus({ preventScroll: true });
  };

  return (
    <nav className={`chapters${open ? ' chapters-open' : ''}`} ref={bar} aria-label="Jump to a chapter">
      <button className="chapter chapters-all" aria-expanded={open} aria-controls="all-chapters" onClick={toggle}>
        <LookIcon down />
        <span>{open ? 'Close' : 'All'}</span>
      </button>
      {open && <span className="chapters-title">Jump to a chapter</span>}
      <div className="chapters-rail" id="all-chapters" ref={rail}>
        {chapters.map((c) => (
          <button
            key={c.id}
            className="chapter"
            aria-current={c.id === current || undefined}
            aria-label={tallies ? `${c.label}, ${c.stars} of ${c.of} stars` : c.label}
            onClick={() => jump(c.id)}
          >
            <span>{c.label}</span>
            {tallies && (
              <span className="chapter-tally">
                <Star on={c.stars === c.of} size={12} />
                {c.stars}/{c.of}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
