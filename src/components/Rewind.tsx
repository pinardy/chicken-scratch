import { useEffect, useRef, useState } from 'react';
import { calledLoose } from '../game/called';
import { BACK, describeRewinds } from '../game/rewind';
import { sfx } from '../game/sound';
import { middleOf, reachOf } from '../game/swap';
import { BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { ToolStat, useInHand, usableNow, type HandTool, type Screen } from './toolKit';
import '../styles/rewind.css';

/** The key that takes it in hand. */
const KEY = 'b';
/** A tap this near to something (pixels) is meant for it. It may be on the move, and nothing else can be meant with the rewind in hand. */
const NEAR = 40;
/** How long the sign stays that there was no room (ms). */
const NO_ROOM = 1400;

const HOW = `Tap one thing, and it goes ${BACK} seconds back along its way.`;

/**
 * The rewind: a tap on one thing, and it goes back to where it was. Taken in hand with its button or the B key. It is not the undo, and
 * neither looks nor sounds like it. Before anything has moved there is nothing to send back, so it can't be taken in hand then.
 */
export function useRewind(game: Attempt, screen: Screen): HandTool {
  const total = game.level.rewinds ?? 0;
  const left = game.rewinds?.left ?? 0;
  const usable = usableNow(game, screen.status, left);
  const [told, setTold] = useState('');
  const [crowded, setCrowded] = useState<Attempt | null>(null);
  const { on, toggle, drop } = useInHand(screen, 'rewind', usable, total ? KEY : null);
  const timer = useRef(0);

  // What there is to see of it on the board is the painter's, which looks at the game.
  useEffect(() => {
    const { rewinds } = game;
    if (!rewinds) return;
    rewinds.inHand = on;
    if (!on) rewinds.refused = null;
    return () => {
      rewinds.inHand = false;
    };
  }, [game, on]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const noRoom = (at: Vec) => {
    const { rewinds } = game;
    rewinds!.refused = at;
    setCrowded(game);
    setTold('There is no room for it there.');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      rewinds!.refused = null;
      setCrowded(null);
    }, NO_ROOM);
  };

  const tap = (at: Vec) => {
    const { rewinds } = game;
    if (!rewinds) return;
    const reach = (NEAR * BOARD_W) / (screen.boardRect.current?.width || 390);
    // Where it would go is there to be seen as well, and to be tapped.
    const thing = rewinds.aim(at, reach) ?? rewinds.aimThere(at, reach);
    rewinds.refused = null;
    setCrowded(null);
    if (!thing || !game.rewind(rewinds.spotOn(thing))) {
      sfx.deny();
      if (thing) {
        const { x, y } = rewinds.then(thing.body)!;
        noRoom([x, y]);
      } else setTold('Nothing there has moved.');
      return;
    }
    drop();
    setTold(`Back it goes. ${rewinds.left ? `${rewinds.left} left.` : 'That was the last rewind.'}`);
  };

  const tool = { id: 'rewind' as const, name: 'Rewind', total, left, usable, on, toggle };
  return {
    ...tool,
    tap,
    choices: () => [...(game.rewinds?.candidates() ?? [])].map((t) => ({ key: t.body, name: 'def' in t ? calledLoose(t.def) : 'shape you drew', at: game.rewinds!.spotOn(t), mid: middleOf(t.body), r: reachOf(t.body) })),
    note: crowded === game ? 'Something is in its old place. Wait until there is room.' : 'Tap what is to go back to where it was.',
    told: total && screen.status === 'running' ? told : '',
    about: total ? describeRewinds(total) : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={HOW} icon={(there) => <RewindIcon left={there} />} />,
  };
}

/** Two arrow heads that point back, as on a tape deck: the undo has the bent arrow. */
const RewindIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'tape-back tape-back-left' : 'tape-back'}>
    <path d="M9.8 4v12L1.8 10z" />
    <path d="M18.2 4v12l-8-6z" />
  </svg>
);
