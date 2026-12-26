import { useSyncExternalStore, type RefObject } from 'react';
import '../../styles/sticker-sign.css';
import { STICKERS_IN_ALL, stickerLog, subscribeStickers, type StickerLog } from '../../stickers/store';

/** The book as it stands, for whatever shows it. */
export const useStickerLog = (): StickerLog => useSyncExternalStore(subscribeStickers, stickerLog);

/** An album with a sticker on its cover. */
const BookIcon = () => (
  <svg className="workshop-icon" viewBox="0 0 60 60" aria-hidden strokeLinejoin="round" strokeLinecap="round">
    <path d="M13 9h34a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H13z" fill="#fff4dc" stroke="#5a3421" strokeWidth="3" />
    <path d="M9 7h34a4 4 0 0 1 4 4v38a4 4 0 0 1-4 4H9z" fill="#b5392c" stroke="#5a3421" strokeWidth="3" />
    <path d="M16 7v46" stroke="#5a3421" strokeWidth="3" />
    <path d="m31.5 17 3.7 7.6 8.3 1.2-6 5.9 1.4 8.3-7.4-3.9-7.4 3.9 1.4-8.3-6-5.9 8.3-1.2z" fill="#f0c24f" stroke="#fff4dc" strokeWidth="6" />
    <path d="m31.5 17 3.7 7.6 8.3 1.2-6 5.9 1.4 8.3-7.4-3.9-7.4 3.9 1.4-8.3-6-5.9 8.3-1.2z" fill="#f0c24f" stroke="#5a3421" strokeWidth="2.2" />
  </svg>
);

/** The sign on the barn that leads to the sticker book. */
export function StickerSign({ button, onOpen }: { button: RefObject<HTMLButtonElement | null>; onOpen: () => void }) {
  const { earned, fresh } = useStickerLog();
  return (
    <button className="henhouse-sign workshop-sign sticker-sign" ref={button} onClick={onOpen}>
      <BookIcon />
      <span className="henhouse-sign-text">
        <strong>Sticker book</strong>
        <span className="sticker-sign-count">
          {Math.min(earned.length, STICKERS_IN_ALL)} of {STICKERS_IN_ALL} stickers
        </span>
      </span>
      {fresh.length > 0 && <span className="new-tag">{fresh.length} new</span>}
    </button>
  );
}
