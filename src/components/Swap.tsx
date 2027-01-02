import { useEffect, useRef, useState } from 'react';
import type { PieceInstance } from '../game/engine';
import { sfx } from '../game/sound';
import { calledLoose } from '../game/called';
import { describeSwaps, middleOf, reachOf } from '../game/swap';
import { BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { ToolStat, useInHand, type HandTool, type Screen } from './toolKit';
import '../styles/swap.css';

/** The key that takes it in hand. */
const KEY = 'v';
/** A tap this near to something (pixels) is meant for it. Things may be on the move, and nothing else can be meant with the swap in hand. */
const NEAR = 40;
/** How long the sign stays that two had no room (ms). */
const NO_ROOM = 1400;

const HOW = 'Tap one thing, then another, and they change places.';

/**
 * The swap: a tap on one thing and a tap on another, and they change places. It is taken in hand with its button or the V key, so a tap
 * can't be mistaken for a dot, and is there before the first shape too, as a swap sets the board going. The first of the two stays
 * picked for as long as the swap is in hand, which leaves all the time in the world to wait for the right moment for the second.
 * Another tap on it, or one on the empty board, lets go of it again.
 */
export function useSwap(game: Attempt, screen: Screen): HandTool {
  const total = game.level.swaps ?? 0;
  const left = game.swaps?.left ?? 0;
  const usable = left > 0 && (screen.status === 'ready' || screen.status === 'running') && !game.playback;
  const [told, setTold] = useState('');
  const [first, setFirst] = useState<{ game: Attempt; piece: PieceInstance } | null>(null);
  const [crowded, setCrowded] = useState<Attempt | null>(null);
  const { on, toggle, drop } = useInHand(screen, 'swap', usable, total ? KEY : null);
  const picked = first?.game === game ? first.piece : null;
  const timer = useRef(0);

  // What there is to see of it on the board is the painter's, which looks at the game.
  useEffect(() => {
    const { swaps } = game;
    if (!swaps) return;
    swaps.inHand = on;
    swaps.picked = on ? picked : null;
    if (!on) swaps.refused = null;
    return () => {
      swaps.inHand = false;
      swaps.picked = null;
    };
  }, [game, on, picked]);
  // Put away, it forgets what was tapped first.
  useEffect(() => {
    if (!on) setFirst(null);
  }, [on]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const noRoom = (spots: Vec[]) => {
    const { swaps } = game;
    sfx.deny();
    swaps!.refused = spots;
    setCrowded(game);
    setTold('There is no room for that.');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      swaps!.refused = null;
      setCrowded(null);
    }, NO_ROOM);
  };

  const tap = (at: Vec) => {
    const { swaps } = game;
    if (!swaps) return;
    const reach = (NEAR * BOARD_W) / (screen.boardRect.current?.width || 390);
    const one = picked && swaps.canSwap(picked) ? picked : null;
    const piece = swaps.aim(at, reach);
    swaps.refused = null;
    setCrowded(null);
    if (!piece || piece === one) {
      if (!one) sfx.deny();
      setFirst(null);
      setTold(one ? 'Let go of it.' : 'Nothing there can change places.');
      return;
    }
    if (!one) {
      sfx.swapPick();
      setFirst({ game, piece });
      setTold('Picked. Now for what it is to change places with.');
      return;
    }
    if (!swaps.plan(one, piece)) return noRoom([middleOf(one.body), middleOf(piece.body)]);
    if (!game.swap(swaps.spotOn(one), swaps.spotOn(piece, one))) {
      sfx.deny();
      return;
    }
    setFirst(null);
    drop();
    setTold(`They have changed places. ${swaps.left ? `${swaps.left} left.` : 'That was the last swap.'}`);
  };

  const tool = { id: 'swap' as const, name: 'Swap', total, left, usable, on, toggle };
  return {
    ...tool,
    tap,
    choices: () => [...(game.swaps?.candidates() ?? [])].map((p) => ({ key: p, name: `${calledLoose(p.def)}${p === picked ? ', picked' : ''}`, at: game.swaps!.spotOn(p), mid: middleOf(p.body), r: reachOf(p.body) })),
    note: crowded === game ? 'No room for that there. Try another, or wait until there is.' : picked ? 'Now tap what it is to change places with.' : 'Tap the two things that are to change places.',
    told: total && (screen.status === 'ready' || screen.status === 'running') ? told : '',
    about: total ? describeSwaps(total) : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={HOW} icon={(there) => <SwapIcon left={there} />} />,
  };
}

/** Two arrows that go round after each other. */
const SwapIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'swapper swapper-left' : 'swapper'}>
    <path d="M3.2 8.6a7 7 0 0 1 12-3.4" />
    <path className="swapper-head" d="M16.6 1.6v4.6H12z" />
    <path d="M16.8 11.4a7 7 0 0 1-12 3.4" />
    <path className="swapper-head" d="M3.4 18.4v-4.6H8z" />
  </svg>
);
