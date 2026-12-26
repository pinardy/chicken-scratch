import { useState } from 'react';
import '../styles/remix.css';
import type { LevelDef } from '../game/types';
import { RemixIcon } from './editor/icons';

// The editor's side of it is only fetched when somebody asks for a copy.
const load = () => import('../editor/remix');

interface Props {
  level: LevelDef;
  /** A copy is among the player's own levels now, under this id. */
  onMade: (id: string) => void;
}

/** The button on the win card that opens a solved level in the editor, as a copy of the player's own. */
export function RemixButton({ level, onMade }: Props) {
  const [trouble, setTrouble] = useState('');

  const make = async () => {
    try {
      const { remix } = await load();
      const id = remix(level);
      if (id === 'no') setTrouble('This level has something in it that the editor can\u2019t hold, so there is no copy of it to be had.');
      else if (id === 'full') setTrouble('There is no room to keep a copy: the browser\u2019s storage is full or switched off.');
      else onMade(id);
    } catch {
      setTrouble('That didn\u2019t load. Try again when you are online.');
    }
  };

  // Tall boards are what the editor can't hold. Whether it can hold this one is looked into when a copy is asked for.
  if (level.tall) return null;
  return (
    <>
      <button type="button" className="btn btn-remix" onClick={make} title="Open a copy in the editor, to change and share">
        <RemixIcon />
        Remix
      </button>
      {trouble && (
        <p className="sheet-trouble" role="alert">
          {trouble}
        </p>
      )}
    </>
  );
}
