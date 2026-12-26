import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles/stickers.css';
import { sfx } from '../../game/sound';
import { backdate } from '../../stickers/judge';
import { subscribeStickerNews, takeStickerNews } from '../../stickers/store';
import { StickerRow } from './StickerRow';

/** How long a note stays (ms). Long enough to read two names, and gone before it is in the way. */
const STAYS = 4200;

/**
 * Stickers that were earned where there is no card to put them on: at a booth, on a board that is still being played, or
 * on the way out of one. A quiet note, out of the way of every button, which takes no taps either.
 */
function StickerToasts() {
  const [shown, setShown] = useState<{ ids: string[]; n: number } | null>(null);

  useEffect(() => {
    const show = () => {
      const ids = takeStickerNews();
      if (ids.length === 0) return;
      sfx.sticker();
      // One on top of another: the note then names them all.
      setShown((had) => ({ ids: [...(had?.ids ?? []), ...ids], n: (had?.n ?? 0) + 1 }));
    };
    show();
    return subscribeStickerNews(show);
  }, []);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), STAYS);
    return () => clearTimeout(timer);
  }, [shown]);

  // Where a board is being played, the note lies along its bottom edge: clear of the buttons around the board, and of the
  // cards and notes that the game puts on it higher up. Anywhere else it is at the top of the screen.
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !shown) return;
    const board = document.querySelector('.board')?.getBoundingClientRect();
    const low = board !== undefined && board.height >= 240 && board.bottom <= window.innerHeight + 1;
    el.toggleAttribute('data-low', low);
    el.style.top = low ? `${board.bottom}px` : '';
    el.style.left = low ? `${board.left + board.width / 2}px` : '';
  }, [shown]);

  // The region is there all along, so that a screen reader hears of what is put into it.
  return (
    <div className="sticker-toasts" role="status" ref={host}>
      {shown && (
        <div className="sticker-toast" key={shown.n}>
          <StickerRow ids={shown.ids} />
        </div>
      )}
    </div>
  );
}

let started = false;

/**
 * Once the barn is up: give out what the saved progress has earned already, without a word, and get ready to tell of
 * what comes after. The notes have a root of their own, as they belong to no screen.
 */
export function startStickers(): void {
  if (started) return;
  started = true;
  backdate();
  const host = document.createElement('div');
  document.body.append(host);
  createRoot(host).render(<StickerToasts />);
}
