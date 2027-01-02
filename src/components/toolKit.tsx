import { useCallback, useEffect, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { Overlay } from '../game/render/theme';
import type { Status, Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import type { Choice } from './pickByKeys';

/*
 * What the tools that are taken in hand and then used with a tap on the board have in common: the hop, the swap, frost, the scarecrow, the
 * rewind, the gust, the lever and the double. Each is a hook in a file of its own (Hop.tsx and so on) that gives back a `HandTool`, and
 * tools.tsx has the list of them. The game screen knows the list only: the button among the readouts, the key, the note over the board while it is in hand,
 * Esc, and the tap all come from here. The eraser, the knife and the whistle are older than this and have their own ways; whatever is
 * taken in hand puts the others away, both ways round.
 */

export type ToolId = 'hop' | 'swap' | 'frost' | 'scarecrow' | 'rewind' | 'gust' | 'lever' | 'clone';

/** Which of these tools is in hand, if any. */
export interface Hand {
  held: ToolId | null;
  /** Take one in hand and put away whatever else was, or with null only put away. */
  take: (id: ToolId | null) => void;
}

/** What a tool is told of the screen it is on. */
export interface Screen {
  status: Status;
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  hand: Hand;
}

/** What the pointer does on the board. */
export type Pointers = Record<'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel', (e: PointerEvent<HTMLCanvasElement>) => void>;

export interface HandTool {
  id: ToolId;
  /** On its button. */
  name: string;
  /** How many the level has, and how many are left: Infinity for as many as you like. A tool of which the level has none is not shown at all. */
  total: number;
  left: number;
  /** Whether it can be taken in hand right now. */
  usable: boolean;
  on: boolean;
  toggle: () => void;
  /**
   * The board was tapped there with this in hand. Without `aim` that is at the moment the finger comes down, which is what something on the
   * move wants. With `aim` it is when the finger is lifted, and `aim` is told where it is on the way (and null when it is gone).
   */
  tap: (at: Vec) => void;
  aim?: (at: Vec | null) => void;
  /**
   * For a tool that is used with a swipe: from where the finger came down to where it was lifted. `swiping` is told of it on the way, to
   * show what would come of it (and null when it is gone). A press that goes nowhere is a `tap`, which can say what to do.
   */
  swipe?: (from: Vec, to: Vec) => void;
  swiping?: (swipe: { from: Vec; to: Vec } | null) => void;
  /**
   * For the keyboard (pickByKeys.ts): everything a tap could be meant for right now. The arrow keys go from one to the next, and Enter is a tap
   * on it. A tool that has `aim` and not this is moved over the board by the arrows, and `where` says for a screen reader what is to be seen there.
   */
  choices?: () => Choice[];
  where?: (at: Vec) => string;
  /** A tool that sees to the arrow keys itself: what they do, to go after "The arrow keys". */
  keys?: string;
  /** For taps that need no tool in hand, as the whistle has them: put round what the pointer does on the board while nothing is in hand. */
  around?: <T extends Pointers>(draw: T, onStart: () => void) => T;
  /** Over the board while it is in hand. */
  note: string;
  /** For a screen reader, after it was used. */
  told: string;
  /** A sentence for the description of the board, or nothing. */
  about: string;
  /** Its button among the readouts under the board. */
  stat: ReactNode;
}

/** Whether this tool is in hand, and its key. `key` is one letter, in lower case. */
export function useInHand({ hand }: Screen, id: ToolId, usable: boolean, key: string | null) {
  const { held, take } = hand;
  const on = usable && held === id;
  const toggle = useCallback(() => {
    if (usable) take(on ? null : id);
  }, [usable, on, id, take]);
  const drop = useCallback(() => take(null), [take]);
  // It can't be used any more: out of the hand with it.
  useEffect(() => {
    if (!usable && held === id) take(null);
  }, [usable, held, id, take]);
  useEffect(() => {
    if (!key) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== key || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key, toggle]);
  return { on, toggle, drop };
}

/** The usual rule for when a tool can be used: some are left, things are moving, and it is no replay. */
export const usableNow = (game: Attempt, status: Status, left: number): boolean => left > 0 && status === 'running' && !game.playback;

interface StatProps {
  tool: Pick<HandTool, 'id' | 'name' | 'total' | 'left' | 'usable' | 'on' | 'toggle'>;
  /** The key that takes it in hand, as it is to be read. */
  keyName: string;
  /** What to do with it, for the tooltip. */
  how: string;
  /** Drawn once for each that the level has, up to `row` of them, and once for all of them beyond that. */
  icon: (left: boolean) => ReactNode;
  row?: number;
}

/** Among the readouts under the board, and built like the eraser's: how many are left. All of it is the button that takes the tool in hand. */
export function ToolStat({ tool: { id, name, total, left, usable, on, toggle }, keyName, how, icon, row = 2 }: StatProps) {
  const count = left === Infinity ? 'no limit' : `${left} left`;
  return (
    <div className={`stat-pins stat-eraser stat-${id}${on ? ' stat-eraser-on' : ''}`}>
      <dt>{name}</dt>
      <dd>
        <button
          aria-pressed={on}
          // Not `disabled`, which would drop the keyboard focus on the way to the first shape.
          aria-disabled={!usable}
          aria-label={`${name}, ${count}`}
          title={`${name} (${keyName}). ${how}`}
          onClick={toggle}
        >
          {total <= row ? Array.from({ length: total }, (_, i) => <span key={i}>{icon(i < left)}</span>) : icon(left > 0)}
        </button>
      </dd>
      <dd className="par">{count}</dd>
    </div>
  );
}

/** A letter in a rounded square: what a tool looks like until its author has drawn it. */
export const LetterIcon = ({ letter, left }: { letter: string; left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'rubber rubber-left' : 'rubber'}>
    <rect className="rubber-sleeve" x={2} y={2} width={16} height={16} rx={4} />
    <text x={10} y={14.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="currentColor" stroke="none">
      {letter}
    </text>
  </svg>
);
