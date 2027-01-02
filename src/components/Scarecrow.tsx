import { useEffect, useState } from 'react';
import { POST } from '../game/scarecrows';
import { sfx } from '../game/sound';
import type { Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { ToolStat, useInHand, type HandTool, type Screen } from './toolKit';
import '../styles/scarecrow.css';

/** The key that takes it in hand. */
const KEY = 'x';

const HOW = 'Tap where it is to stand. Foxes and crows keep out of its ring.';

/** A hat, a head and arms held out. */
const ScarecrowIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'rubber rubber-left' : 'rubber'}>
    <path className="scarecrow-pole" d="M10 9.5V18.5M6.5 18.5H13.5" />
    <path className="scarecrow-coat" d="M1.5 9H18.5V12H12.5L13 15.5H7L7.5 12H1.5Z" />
    <circle className="scarecrow-head" cx={10} cy={6.5} r={2.8} />
    <path className="scarecrow-hat" d="M5 4.5H15M7.3 4.5L8.3 1.5H11.7L12.7 4.5Z" />
  </svg>
);

/**
 * The scarecrow: taken in hand with its button or the X key, and then put down with a tap. While the finger is on the board it shows
 * where it would stand and how far it would scare (render/scarecrow.ts), and it goes there when the finger is lifted. It can be put
 * down before the first shape, which sets nothing going. tools.tsx has the line that puts it on the screen.
 */
export function useScarecrow(game: Attempt, screen: Screen): HandTool {
  const total = game.level.scarecrows ?? 0;
  const left = game.scarecrows?.left ?? 0;
  const usable = left > 0 && (screen.status === 'ready' || screen.status === 'running') && !game.playback;
  const [told, setTold] = useState('');
  const { on, toggle, drop } = useInHand(screen, 'scarecrow', usable, total ? KEY : null);

  const aim = (at: Vec | null) => {
    if (game.scarecrows) game.scarecrows.aim = at;
  };
  // Put away, it is nowhere.
  useEffect(() => {
    if (!on && game.scarecrows) game.scarecrows.aim = null;
  }, [on, game]);

  const tap = (at: Vec) => {
    if (!game.scare(at)) {
      sfx.deny();
      setTold((was) => (was === 'No room for it there.' ? 'No room for it there.\u00a0' : 'No room for it there.'));
      return;
    }
    drop();
    const more = game.scarecrows?.left ?? 0;
    setTold(`The scarecrow stands. ${more ? `${more} left.` : 'That was the last one.'}`);
  };

  const tool = { id: 'scarecrow' as const, name: 'Scarecrow', total, left, usable, on, toggle };
  return {
    ...tool,
    tap,
    aim,
    where: (at) => {
      const { x, y, ok } = game.scarecrows!.spot(at);
      return `${x.toFixed(1)} across, ${ok ? `standing ${Math.max(0, y - POST.h / 2).toFixed(1)} up` : 'no room for it there'}.`;
    },
    note: 'Tap where the scarecrow is to stand.',
    told: total && (screen.status === 'ready' || screen.status === 'running') ? told : '',
    about: total
      ? `You have ${total === 1 ? 'a scarecrow' : `${total} scarecrows`} to put down, with the X key or the Scarecrow button and then a tap. It needs level ground. A fox on his round turns back at its ring, a fox who can\u2019t get away from it runs off, and a crow takes nothing from inside it.`
      : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={HOW} icon={(there) => <ScarecrowIcon left={there} />} />,
  };
}
