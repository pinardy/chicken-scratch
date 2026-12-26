import { useRef, useState } from 'react';

// A side room that few will visit: only fetched when it is opened.
const load = () => import('./SoundBoard');

/** The row in the settings that opens the sound board. */
export function SoundBoardRow() {
  const [Board, setBoard] = useState<Awaited<ReturnType<typeof load>>['default'] | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const row = useRef<HTMLButtonElement>(null);

  const onOpen = async () => {
    try {
      const { default: board } = await load();
      setBoard(() => board);
      setOpen(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <button ref={row} type="button" className="setting" aria-haspopup="dialog" onClick={onOpen}>
        <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
          <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
          <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
          <path d="m12.6 11.6 4.6 2.7-4.6 2.7z" />
        </svg>
        <span className="setting-name">
          Sound board
          <small>{failed ? 'That didn\u2019t load. Try again when you are online.' : 'Hear every sound the game makes'}</small>
        </span>
        <span className="setting-open" aria-hidden>
          Open
        </span>
      </button>
      {open && Board && <Board from={row} onClose={() => setOpen(false)} />}
    </>
  );
}
