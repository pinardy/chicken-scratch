import { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/stickers.css';
import { PAGES, STICKERS, type Sticker } from '../../stickers/list';
import { loadSaved, type Saved } from '../../stickers/saved';
import { seenStickers, type Tallies } from '../../stickers/store';
import { BackIcon } from '../icons';
import StickerArt from './StickerArt';
import { useStickerLog } from './StickerSign';

/** How far along a sticker is that counts something, or null for one that doesn't, or has got there. */
function soFarOf(s: Sticker, saved: Saved, tallies: Tallies): string | null {
  const [now, of] = s.tally ? [tallies[s.tally[0]], s.tally[1]] : (s.soFar?.(saved) ?? [0, 0]);
  if (of === 0 || now < 1 || now >= of) return null;
  return `${Math.floor(now)} of ${of} so far`;
}

/**
 * The sticker book: every sticker there is, a page for each kind. One that has been earned is there in colour. One that
 * hasn't is an empty outline with how to earn it, and a secret one keeps even that to itself. Each is a thing of its own
 * to stop at, with all of that in words.
 */
export default function StickerBook({ onBack }: { onBack: () => void }) {
  const { earned, fresh, tallies } = useStickerLog();
  const heading = useRef<HTMLHeadingElement>(null);
  // Remembered from before this visit marks them as seen, so the tags stay up while the player looks.
  const [news] = useState(fresh);
  const saved = useMemo(loadSaved, []);
  const have = STICKERS.filter((s) => earned.includes(s.id));

  useEffect(() => {
    seenStickers(news);
  }, [news]);

  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className="select sticker-book">
      <button className="btn btn-quiet henhouse-back" onClick={onBack} title="Barn (Esc)">
        <BackIcon />
        Barn
      </button>

      <div className="book">
        <header className="book-cover">
          <h1 className="wordmark" ref={heading} tabIndex={-1}>
            Sticker book
          </h1>
          <p className="book-count">
            {have.length} of {STICKERS.length} stickers
          </p>
          <p className="book-lede">For feats and funny business, anywhere in the game. A sticker once earned is yours for good.</p>
        </header>

        {PAGES.map((page) => {
          const all = STICKERS.filter((s) => s.page === page.id);
          return (
            <section className={`book-page book-page-${page.id}`} key={page.id} aria-labelledby={`book-${page.id}`}>
              <header className="book-page-head">
                <h2 id={`book-${page.id}`}>{page.name}</h2>
                <p className="book-blurb">{page.blurb}</p>
                <p className="book-tally">
                  {all.filter((s) => earned.includes(s.id)).length} of {all.length}
                  <span className="hidden-text"> earned</span>
                </p>
              </header>
              <ul className="book-stickers">
                {all.map((s) => {
                  const on = earned.includes(s.id);
                  const dark = !on && s.secret === true;
                  const soFar = on ? null : soFarOf(s, saved, tallies);
                  return (
                    // Nothing happens when one is pressed, but each can be stopped at, so that the keyboard gets to every one of them.
                    <li key={s.id} className={`book-sticker${on ? ' book-sticker-on' : ''}`} tabIndex={0}>
                      <StickerArt id={s.id} on={on} size={76} />
                      <span className="book-sticker-name">
                        {dark ? 'A secret' : s.name}
                        {/* In words as well, and in the order that makes a sentence of it. */}
                        <span className="hidden-text">
                          {on ? ', earned' : ', not earned yet'}
                          {news.includes(s.id) && ', new'}.{' '}
                        </span>
                      </span>
                      <span className="book-sticker-how">{dark ? 'Nobody says how. Keep playing about.' : s.how}</span>
                      {soFar && (
                        <span className="book-sticker-so-far">
                          <span className="hidden-text"> </span>
                          {soFar}
                        </span>
                      )}
                      {on && (
                        <span className="book-sticker-got" aria-hidden>
                          <svg viewBox="0 0 12 12" width="12" height="12">
                            <path d="m2 6.5 2.8 3L10 3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          Earned
                        </span>
                      )}
                      {news.includes(s.id) && (
                        <span className="new-tag" aria-hidden>
                          New
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        <p className="book-foot">Levels that you build yourself earn no stickers, apart from the one for building them.</p>
      </div>
    </main>
  );
}
