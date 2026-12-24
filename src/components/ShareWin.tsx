import { useEffect, useRef, useState } from 'react';
import type { Result } from '../game/types';
import type { Attempt } from '../game/undo';
import { ShareIcon } from './editor/icons';

// Painting and sharing the picture is only fetched once there is a win to show.
const load = () => import('./ShareDialog');

interface Props {
  game: Attempt;
  result: Result;
  number?: number;
  link?: () => string;
  /** The date, if it is a daily puzzle. */
  daily?: string;
}

/** The button on the win card that makes a picture of the win. */
export function ShareWin({ game, result, number, link, daily }: Props) {
  const [Dialog, setDialog] = useState<Awaited<ReturnType<typeof load>>['ShareDialog'] | null>(null);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);

  // Ready by the time the button is pressed.
  useEffect(() => void load().catch(() => {}), []);

  const onOpen = async () => {
    try {
      const { ShareDialog } = await load();
      setDialog(() => ShareDialog);
      setOpen(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <button ref={button} type="button" className="btn" onClick={onOpen} aria-haspopup="dialog" title={failed ? 'That didn\u2019t load. Try again when you are online.' : undefined}>
        <ShareIcon />
        {failed ? 'Try again' : 'Share'}
      </button>
      {open && Dialog && <Dialog game={game} win={{ result, title: game.level.title, number, link, daily }} from={button} onClose={() => setOpen(false)} />}
    </>
  );
}
