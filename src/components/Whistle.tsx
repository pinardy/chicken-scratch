import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { dist } from '../game/geometry';
import { FLOOR_BAND, type Overlay } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Status, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { HOLD, bodiesOfAny, type Listener } from '../game/whistle';
import { inDialog } from './FastForward';

/** More than this many are shown as a number. */
const ROW = 2;
/** A press this near to something on the move (pixels) is meant for it: a target of 44 px at the least. */
const THUMB = 24;
const MOUSE = 10;
/** With the whistle in hand nothing else can be meant, so it reaches further. */
const FAR = 60;
/** What goes slower than this (m/s) has to be hit squarely. Next to it, a tap is as likely to be a dot. */
const ON_THE_MOVE = 0.6;
/** A press that travels further (m) or takes longer (ms) than this is no tap. */
const SLOP = 0.3;
const TAP = 450;
/** In the heat of the moment people tap twice. Another whistle at the same thing this soon (s) isn't meant to let it go. */
const TWICE = 0.4;

interface Handlers {
  onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
}

interface Options {
  status: Status;
  overlayRef: RefObject<Overlay>;
  boardRect: RefObject<DOMRect | null>;
  /** The board is held, and the pen has it to itself. */
  busy: boolean;
  /** What is in hand instead, if anything. */
  tool: { toggle: () => void } | null;
}

/**
 * The whistle on levels that have one. A tap on something works at once, as no line can start there. A tap just beside something that is on
 * the move is meant for that too, unless it turns into a line. Taking the whistle in hand, with its button or the W key, is the careful way:
 * nothing can be drawn by mistake, and it reaches much further. It goes back by itself.
 */
export function useWhistle(game: Attempt, { status, overlayRef, boardRect, busy, tool }: Options) {
  const total = game.level.whistles ?? 0;
  const left = game.whistles?.left ?? 0;
  const usable = left > 0 && status === 'running' && !game.playback;
  const [held, setHeld] = useState<Attempt | null>(null);
  const [told, setTold] = useState('');
  const on = usable && held === game && !tool;
  const near = useRef<{ id: number; at: Vec; when: number; of: Listener } | null>(null);

  const [other, putAway] = [tool !== null, tool?.toggle];
  const toggle = useCallback(() => {
    if (!usable) return;
    putAway?.();
    setHeld((was) => (was === game ? null : game));
  }, [usable, game, putAway]);
  // One tool in the hand at a time.
  useEffect(() => {
    if (other) setHeld(null);
  }, [other]);

  useEffect(() => {
    overlayRef.current.whistling = on;
  }, [on, game, overlayRef]);

  useEffect(() => {
    if (!total) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'w' && e.key !== 'W') || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total, toggle]);

  /** Whistle at this one, wherever it is by now. */
  const whistle = (of: Listener, p?: Vec) => {
    const { whistles } = game;
    const hold = whistles?.holdOn(of);
    if (!whistles || (hold && whistles.time - hold.since < TWICE)) return;
    const at = p ?? spotOn(game, of);
    if (!at || !game.whistle(at)) {
      sfx.deny();
      return;
    }
    setHeld(null);
    setTold(hold ? 'It moves again.' : `It stands still for ${HOLD} seconds. ${whistles.left ? `${whistles.left} left.` : 'That was the last whistle.'}`);
  };

  /** `draw` is what the pointer does on the board otherwise, and `onStart` hears of a whistle as of any other line. */
  const around = <T extends Handlers>(draw: T, onStart: () => void): T => {
    if (!total) return draw;
    const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>): { p: Vec; px: number } => {
      const r = (boardRect.current = e.currentTarget.getBoundingClientRect());
      const [x, y] = pointOn(r, e.clientX, e.clientY, overlayRef.current.lean);
      return { p: [x * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - y * (BOARD_H + FLOOR_BAND)], px: BOARD_W / r.width };
    };
    return {
      ...draw,
      onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        const { whistles } = game;
        if (!whistles || busy || tool || near.current || game.playback || status !== 'running' || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return draw.onPointerDown(e);
        const { p, px } = toWorld(e);
        // A tap on what has been drawn is for the pins or the eraser, where there are any, and a press on a loaded slingshot is for that.
        const theirs = game.level.pins !== undefined || Boolean(game.eraser?.left);
        const reach = px * (on ? FAR : e.pointerType === 'mouse' ? MOUSE : THUMB);
        if (!on && game.slings && game.slings.gripAt(p, reach) >= 0) return draw.onPointerDown(e);
        const aim = whistles.aim(p, reach, !on && theirs);
        if (on) {
          onStart();
          if (aim) whistle(aim.of);
          else sfx.deny();
          return;
        }
        const there = aim && (whistles.left > 0 || whistles.holdOn(aim.of));
        if (!there || (aim.far > 0 && !bodiesOfAny(aim.of).some((b) => b.getLinearVelocity().length() > ON_THE_MOVE))) return draw.onPointerDown(e);
        // Where a line can start, it is a tap or a line, and only letting go will tell. That goes for rope on top of things as well.
        if (game.beginStroke(p)) {
          game.cancelStroke();
          near.current = { id: e.pointerId, at: p, when: performance.now(), of: aim.of };
          return draw.onPointerDown(e);
        }
        onStart();
        whistle(aim.of, aim.far > 0 ? undefined : p);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current?.id === e.pointerId && dist(near.current.at, toWorld(e).p) > SLOP) near.current = null;
        draw.onPointerMove(e);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        const tap = near.current;
        if (tap?.id !== e.pointerId) return draw.onPointerUp(e);
        near.current = null;
        if (performance.now() - tap.when > TAP) return draw.onPointerUp(e);
        draw.onPointerCancel(e);
        whistle(tap.of);
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current?.id === e.pointerId) near.current = null;
        draw.onPointerCancel(e);
      },
    };
  };

  return { total, left, usable, on, toggle, around, told: total && status === 'running' ? told : '' };
}

/** A spot on it that nothing else is nearer to. */
function spotOn({ whistles }: Attempt, of: Listener): Vec | null {
  for (const body of bodiesOfAny(of)) {
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      const aim = whistles!.aim([(lo.x + hi.x) / 2, (lo.y + hi.y) / 2], 0.05);
      if (aim?.of === of) return aim.at;
    }
  }
  return null;
}

const WhistleIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'tooter tooter-left' : 'tooter'}>
    <path d="M1.8 6.2h15.4a1 1 0 0 1 1 1v2.3h-5.4a4.7 4.7 0 1 1-8.7-.2L1.8 8.9z" />
    <circle className="tooter-pea" cx={8.4} cy={11.6} r={1.7} />
  </svg>
);

/** Among the readouts under the board: how many whistles are left. All of it is the button that takes it in hand. */
export function WhistleStat({ whistle: { total, left, usable, on, toggle } }: { whistle: ReturnType<typeof useWhistle> }) {
  return (
    <div className={`stat-pins stat-eraser stat-whistle${on ? ' stat-eraser-on' : ''}`}>
      <dt>Whistle</dt>
      <dd>
        <button aria-pressed={on} aria-disabled={!usable} aria-label={`Whistle, ${left} left`} title="Whistle (W). You can also just tap something that moves." onClick={toggle}>
          {total <= ROW ? Array.from({ length: total }, (_, i) => <WhistleIcon key={i} left={i < left} />) : <WhistleIcon left={left > 0} />}
        </button>
      </dd>
      <dd className="par">{left} left</dd>
    </div>
  );
}

export const WHISTLE_NOTE = 'Tap what is to stand still.';
