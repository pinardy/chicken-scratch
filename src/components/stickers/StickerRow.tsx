import { Suspense, lazy } from 'react';
import '../../styles/stickers.css';
import { stickerOf } from '../../stickers/list';

// The pictures are a chunk of their own, shared with the book. Until it is here its place is kept free.
const StickerArt = lazy(() => import('./StickerArt'));

/** At most this many pictures in a row. Of more than that, only how many they are is told. */
const SHOWN = 3;

interface Props {
  /** The stickers that the win has earned, by id. */
  ids: readonly string[];
  /** The win is only just in, so they may come flying. */
  cheering?: boolean;
}

/** New stickers on the card of the win that earned them: small, named, and out of the way of every button. */
export function StickerRow({ ids, cheering }: Props) {
  const stickers = ids.flatMap((id) => stickerOf(id) ?? []);
  if (stickers.length === 0) return null;
  const names = stickers.map((s) => s.name);
  return (
    <p className="sticker-row" data-landing={cheering || undefined}>
      <span className="sticker-row-art" aria-hidden>
        <Suspense>
          {stickers.slice(0, SHOWN).map((s) => (
            <StickerArt key={s.id} id={s.id} on size={40} />
          ))}
        </Suspense>
      </span>
      <span className="sticker-row-text">
        {stickers.length === 1 ? 'New sticker' : `${stickers.length} new stickers`}
        <strong>{names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length === 3 ? names[2] : `${names.length - 2} more`}`}</strong>
      </span>
    </p>
  );
}
