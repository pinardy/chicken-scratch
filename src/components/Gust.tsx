import { useEffect, useRef, useState } from 'react';
import '../styles/gust.css';
import { wayOf } from '../game/gusts';
import { bodiesOf } from '../game/stroke';
import { sfx } from '../game/sound';
import type { Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import { ToolStat, useInHand, type HandTool, type Screen } from './toolKit';

/** The key that takes it in hand. On levels with checkpoints the same key goes back to the flag, and those have no gusts. */
const KEY = 'g';
/** A press on an arrow key turns it by so much. */
const TURN = Math.PI / 12;

const HOW = 'Swipe across the board the way the wind is to blow.';
const NO_WAY = 'Swipe, so that the wind knows which way to go.';
const NO_ROOM = 'There is no room for wind in there.';

/**
 * The gust: taken in hand with its button or the G key, and then a swipe the way the wind is to blow. On the way it shows where
 * (render/gusts.ts). With the keyboard alone: the left and right arrow keys turn it, up and down pick what it blows at, and Enter
 * has it blow. tools.tsx has the line that puts it on the screen.
 */
export function useGust(game: Attempt, screen: Screen): HandTool {
  const { status } = screen;
  const total = game.level.gusts ?? 0;
  const left = game.gusts?.left ?? 0;
  // Before the first shape too: it can be what sets it all going. Where the board is held for pins or for a piece to be put somewhere, it waits for Let go.
  const usable = left > 0 && !game.playback && (status === 'running' || (status === 'ready' && game.level.pins === undefined && !game.placing));
  const [told, setTold] = useState('');
  const { on, toggle, drop } = useInHand(screen, 'gust', usable, total ? KEY : null);

  /** A screen reader only speaks up when the words change. */
  const tell = (text: string) => setTold((was) => (was === text ? `${text}\u00a0` : text));

  const swipe = (from: Vec, to: Vec) => {
    if (!game.gust(from, to)) {
      sfx.deny();
      tell(NO_ROOM);
      return;
    }
    drop();
    const more = game.gusts?.left ?? 0;
    tell(`The wind blows ${wayOf(from, to)}. ${more ? `${more} left.` : 'That was the last gust.'}`);
  };

  const blow = useRef(swipe);
  useEffect(() => {
    blow.current = swipe;
  });
  useEffect(() => {
    const { gusts } = game;
    if (!on || !gusts) return;
    // What the keys point it at: one of the loose things, the hen first, wherever that is by the time it blows.
    const loose = () => [...game.pieces.map((p) => p.body), ...game.drawn.map((d) => bodiesOf(d)[0])].filter((b) => b.isDynamic() && b.isActive());
    let which = Math.max(0, loose().findIndex((b) => b === game.pieces.find((p) => p.def.id === 'hen')?.body));
    let turn = 0;
    let keyed = false;
    const at = (): Vec => {
      const all = loose();
      const p = all[which % all.length]?.getWorldCenter();
      return p ? [p.x, p.y] : [5, 7];
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      const way = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      const go = (e.key === 'Enter' || e.key === ' ') && keyed;
      if (!way && !step && !go) return;
      // The same keys tip the board, move the view and press buttons.
      e.preventDefault();
      e.stopPropagation();
      const to = ([x, y]: Vec): Vec => [x + 2 * Math.cos(turn), y + 2 * Math.sin(turn)];
      if (go) {
        if (!e.repeat) blow.current(at(), to(at()));
        return;
      }
      if (keyed && way) turn += way * TURN;
      if (keyed && step) which = (which + step + loose().length) % Math.max(1, loose().length);
      keyed = true;
      // It goes along with whatever it is pointed at.
      gusts.aim = {
        get at() {
          return at();
        },
        get to() {
          return to(at());
        },
      };
      tell(`Pointing ${wayOf([0, 0], to([0, 0]))}. Enter has it blow.`);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      // Put away, it blows nowhere.
      gusts.aim = null;
    };
  }, [on, game]);

  const tool = { id: 'gust' as const, name: 'Gust', total, left, usable, on, toggle };
  return {
    ...tool,
    // A tap is no direction. It costs nothing, and says what to do.
    tap: () => {
      sfx.deny();
      tell(NO_WAY);
    },
    swipe,
    keys: 'turn it to the left and right, and up and down choose what it blows at. Enter has it blow',
    swiping: (s) => {
      if (game.gusts) game.gusts.aim = s && { at: s.from, to: s.to };
    },
    note: told.startsWith(NO_WAY) || told.startsWith(NO_ROOM) ? told : HOW,
    told: total && (status === 'ready' || status === 'running') ? told : '',
    about: total
      ? `You can have the wind blow, ${total === 1 ? 'once' : `${total} times`}, with the G key or the Gust button and then a swipe. It pushes as hard as a strong fan, for less than a second. With the keyboard, the left and right arrow keys turn it, up and down choose what it blows at, and Enter has it blow.`
      : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how={HOW} icon={(there) => <WindIcon left={there} />} />,
  };
}

/** Two curls of wind. */
const WindIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'gusty gusty-left' : 'gusty'}>
    <path d="M1.5 8H12.2a2.8 2.8 0 1 0-2.7-3.6" />
    <path d="M4 11.6H15.6a2.7 2.7 0 1 1-2.6 3.5" />
    <path d="M1.5 15H8.5" />
  </svg>
);
