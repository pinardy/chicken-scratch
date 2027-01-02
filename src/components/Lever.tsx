import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import '../styles/lever.css';
import type { PieceInstance } from '../game/engine';
import { dist } from '../game/geometry';
import { describeLevers, readLever } from '../game/levers';
import { FLOOR_BAND } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import { ToolStat, useInHand, type HandTool, type Pointers, type Screen } from './toolKit';

/** It flips the lever. Where there are more, Shift with it goes on to the next. */
const KEY = 'l';
/** A finger reaches this far from the middle of a lever (pixels), so that it is a target of 44 px however small the board, and this far beyond its edge at the least. */
const THUMB = 23;
const MARGIN = 7;
/** With the lever in hand nothing else can be meant, so it reaches further. */
const FAR = 60;
/** A press that travels further (m) or takes longer (ms) than this is no tap. */
const SLOP = 0.3;
const TAP = 450;
const HOW = 'Tap the lever that is to be flipped.';

/**
 * The lever: a tap on one that stands on the board, and it changes over. No tool has to be taken in hand for it, as with the hop, and nothing can
 * be drawn on a lever anyway. A tap just beside it is meant for it too, unless it turns into a line. The button is the flip itself where there is
 * one lever, and where there are more it takes the lever in hand, so that a tap goes to the nearest.
 */
export function useLever(game: Attempt, screen: Screen): HandTool {
  const { status, overlayRef, boardRect } = screen;
  const levers = game.levers?.levers.map((l) => l.piece) ?? [];
  const total = levers.length ? (game.level.flips ?? Infinity) : 0;
  const left = game.levers?.left ?? 0;
  const usable = left > 0 && !game.playback && (status === 'running' || status === 'ready');
  const [told, setTold] = useState('');
  /** Which one the key is for, once the player has said so. */
  const [pick, setPick] = useState<number | null>(null);
  const { on, toggle, drop } = useInHand(screen, 'lever', usable, null);
  const near = useRef<{ id: number; at: Vec; when: number; lever: PieceInstance } | null>(null);

  // An undo brings another board, and the ring goes along.
  useEffect(() => {
    if (game.levers) game.levers.chosen = pick === null || !usable ? null : (game.levers.levers[pick] ?? null);
  }, [game, pick, usable]);

  const flip = (lever: PieceInstance | null | undefined) => {
    const p = lever?.body.getPosition();
    if (!usable || !p || !game.flip([p.x, p.y])) {
      sfx.deny();
      return;
    }
    drop();
    const more = game.levers?.left ?? 0;
    setTold(`${readLever(game.levers!, lever!)}${more === Infinity ? '' : more ? ` ${more} left.` : ' That was the last flip.'}`);
  };

  const key = useRef<(next: boolean) => void>(() => {});
  useEffect(() => {
    key.current = (next) => {
      if (!next) return flip(levers[pick ?? 0]);
      if (levers.length < 2 || !usable) return;
      const to = pick === null ? 0 : (pick + 1) % levers.length;
      setPick(to);
      setTold(`Lever ${to + 1} of ${levers.length}.`);
    };
  });
  useEffect(() => {
    if (!total) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== KEY || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      key.current(e.shiftKey);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  /** Metres to a pixel on the board, as it was last measured. */
  const px = () => BOARD_W / (boardRect.current?.width ?? 390);

  /** With nothing in hand. `draw` is what the pointer does on the board otherwise, and `onStart` hears of a flip as of any line. */
  const around = <T extends Pointers>(draw: T, onStart: () => void): T => {
    if (!total) return draw;
    const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>): Vec => {
      const r = (boardRect.current = e.currentTarget.getBoundingClientRect());
      const [x, y] = pointOn(r, e.clientX, e.clientY, overlayRef.current.lean);
      return [x * BOARD_W, BOARD_H + (overlayRef.current.low ?? 0) - y * (BOARD_H + FLOOR_BAND)];
    };
    return {
      ...draw,
      onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current || game.playback || status === 'won' || status === 'lost' || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return draw.onPointerDown(e);
        const at = toWorld(e);
        const on = game.levers?.near(at, 0);
        // Right on it. With no flip left nothing else happens either.
        if (on) {
          onStart();
          return flip(on);
        }
        const beside = e.pointerType === 'mouse' || !usable ? null : game.levers?.near(at, 2);
        const shape = beside?.def.shape;
        if (beside && shape?.kind === 'box' && game.levers!.near(at, Math.max(MARGIN * px(), THUMB * px() - Math.min(shape.w, shape.h) / 2)) === beside) {
          // A tap or a line: only letting go will tell. Where no line can start it is a tap.
          if (!game.beginStroke(at)) {
            onStart();
            return flip(beside);
          }
          game.cancelStroke();
          near.current = { id: e.pointerId, at, when: performance.now(), lever: beside };
        }
        draw.onPointerDown(e);
      },
      onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current?.id === e.pointerId && dist(near.current.at, toWorld(e)) > SLOP) near.current = null;
        draw.onPointerMove(e);
      },
      onPointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        const was = near.current;
        if (was?.id !== e.pointerId) return draw.onPointerUp(e);
        near.current = null;
        if (performance.now() - was.when > TAP) return draw.onPointerUp(e);
        draw.onPointerCancel(e);
        onStart();
        flip(was.lever);
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current?.id === e.pointerId) near.current = null;
        draw.onPointerCancel(e);
      },
    };
  };

  const one = levers.length === 1;
  const tool = { id: 'lever' as const, name: one ? 'Lever' : 'Levers', total, left, usable, on, toggle: one ? () => flip(levers[0]) : toggle };
  return {
    ...tool,
    tap: (at) => flip(game.levers?.near(at, FAR * px())),
    choices: () => levers.map((l) => ({ key: l, name: 'lever', at: [l.body.getPosition().x, l.body.getPosition().y] as Vec, r: 0.6 })),
    around,
    note: HOW,
    told: total && (status === 'ready' || status === 'running') ? told : '',
    about: total ? `${describeLevers(game.levers!)} Flip ${one ? 'it with a tap or the L key' : 'one with a tap. The L key flips the chosen one, and Shift+L goes on to the next'}${total === Infinity ? '' : `, ${total === 1 ? 'once' : `${total} times`} in all`}.` : '',
    stat: (
      <ToolStat
        tool={tool}
        keyName={one ? KEY.toUpperCase() : `${KEY.toUpperCase()}, and Shift+${KEY.toUpperCase()} for the next`}
        how={one ? 'You can also tap the lever itself.' : 'You can also just tap a lever.'}
        icon={(there) => <LeverIcon left={there} />}
      />
    ),
  };
}

/** A handle on its foot, and the arrow that says it goes over. */
const LeverIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'switcher switcher-left' : 'switcher'}>
    <path className="switcher-foot" d="M4.5 17h11v-3.5h-11z" />
    <path className="switcher-arm" d="M10 13.5L5.8 6.2" />
    <circle className="switcher-knob" cx={5.3} cy={5.2} r={2.4} />
    <path className="switcher-arrow" d="M10.2 4.2c3 0 5 1.6 5.6 4.4M17.8 6.4l-1.9 2.4-2.6-1.3" />
  </svg>
);
