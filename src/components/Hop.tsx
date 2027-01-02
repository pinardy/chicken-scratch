import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import '../styles/hop.css';
import type { PieceInstance } from '../game/engine';
import { dist } from '../game/geometry';
import { describeHops } from '../game/hop';
import { FLOOR_BAND } from '../game/render/theme';
import { pointOn } from '../game/render/tilt';
import { sfx } from '../game/sound';
import { BOARD_H, BOARD_W, type Vec } from '../game/types';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import { ToolStat, useInHand, type HandTool, type Pointers, type Screen } from './toolKit';

/** With one hen on the board it is the hop itself, and with more it takes the hop in hand. H is the hint's. */
const KEY = 'j';
/** A press this near to a hen on the move (pixels) is meant for her: a target of 44 px at the least. The whistle's numbers. */
const THUMB = 24;
const MOUSE = 10;
/** With the hop in hand nothing else can be meant, so it reaches further. */
const FAR = 60;
/** A hen who goes slower than this (m/s) has to be hit squarely. Next to her, a tap is as likely to be a dot. */
const ON_THE_MOVE = 0.6;
/** A press that travels further (m) or takes longer (ms) than this is no tap. */
const SLOP = 0.3;
const TAP = 450;
const HOW = 'Tap the hen who is to hop.';

/**
 * The hop: a tap on a hen, and she jumps once. No tool has to be taken in hand for it, as nothing can be drawn on a hen anyway. A tap
 * just beside a hen who is on the move is meant for her too, unless it turns into a line. Taking the hop in hand, with its button or
 * its key, is the careful way: nothing can be drawn by mistake, and it reaches much further. It goes back by itself.
 *
 * Where a level has the whistle as well, a tap on a hen is a hop for as long as there is one left: hopping is all a tap on her is good
 * for on most levels, and a whistle by mistake would stop her dead in the air. The whistle gets at her when it is taken in hand.
 */
export function useHop(game: Attempt, screen: Screen): HandTool {
  const { status, overlayRef, boardRect } = screen;
  const total = game.level.hops ?? 0;
  const left = game.hops?.left ?? 0;
  // Before the first shape too: a hop can be what sets it all going. Where the board is held for pins or for a piece to be put somewhere, it waits for Let go.
  const usable = left > 0 && !game.playback && (status === 'running' || (status === 'ready' && game.level.pins === undefined && !game.placing));
  const [told, setTold] = useState('');
  const { on, toggle, drop } = useInHand(screen, 'hop', usable, null);
  const near = useRef<{ id: number; at: Vec; when: number; hen: PieceInstance } | null>(null);

  /** Have this one hop, wherever she is by now. */
  const hopHer = (hen: PieceInstance | undefined) => {
    const p = hen?.body.getPosition();
    if (!usable || !p || !game.hop([p.x, p.y])) {
      sfx.deny();
      return;
    }
    drop();
    const more = game.hops?.left ?? 0;
    setTold(`She hops. ${more ? `${more} left.` : 'That was the last hop.'}`);
  };

  const key = useRef(() => {});
  useEffect(() => {
    key.current = () => {
      const hens = game.hops ? [...game.hops.hoppers()] : [];
      // Nobody to choose between: the key is the hop.
      if (hens.length === 1 && usable) hopHer(hens[0]);
      else toggle();
    };
  });
  useEffect(() => {
    if (!total) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== KEY || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e)) return;
      key.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [total]);

  /** Metres to a pixel on the board, as it was last measured. */
  const px = () => BOARD_W / (boardRect.current?.width ?? 390);

  /** With the hop in hand: the hen nearest to the tap. */
  const tap = (at: Vec) => hopHer(game.hops?.aim(at, FAR * px())?.hen);

  /** With nothing in hand. `draw` is what the pointer does on the board otherwise, and `onStart` hears of a hop as of any line. */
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
        const { hops } = game;
        if (!hops || !usable || near.current || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return draw.onPointerDown(e);
        const p = toWorld(e);
        const reach = px() * (e.pointerType === 'mouse' ? MOUSE : THUMB);
        // A press on a loaded slingshot is for that, whoever lies in it.
        if (game.slings && game.slings.gripAt(p, reach) >= 0) return draw.onPointerDown(e);
        const aim = hops.aim(p, reach);
        if (!aim) return draw.onPointerDown(e);
        const can = hops.canHop(aim.hen);
        // Beside her it is for her only while she is on the move and could hop. And while the board is held for pins, a tap next to her is for those.
        const held = game.waiting && game.level.pins !== undefined;
        if (aim.far > 0 && (!can || held || aim.hen.body.getLinearVelocity().length() <= ON_THE_MOVE)) return draw.onPointerDown(e);
        // Where a line can start, it is a tap or a line, and only letting go will tell. That goes for rope, which starts on top of her.
        if (game.beginStroke(p)) {
          game.cancelStroke();
          if (can) near.current = { id: e.pointerId, at: p, when: performance.now(), hen: aim.hen };
          return draw.onPointerDown(e);
        }
        // Right on her. If she can't just now, nothing else happens either: least of all a whistle, which would stop her where she is.
        onStart();
        if (can) hopHer(aim.hen);
        else sfx.deny();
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
        hopHer(was.hen);
      },
      onPointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => {
        if (near.current?.id === e.pointerId) near.current = null;
        draw.onPointerCancel(e);
      },
    };
  };

  const tool = { id: 'hop' as const, name: 'Hop', total, left, usable, on, toggle };
  return {
    ...tool,
    tap,
    choices: () =>
      [...(game.hops?.hoppers() ?? [])].map((hen) => {
        const { x, y } = hen.body.getPosition();
        return { key: hen, name: 'hen', at: [x, y], r: hen.def.shape.kind === 'ball' ? hen.def.shape.r : 0.5 };
      }),
    around,
    note: HOW,
    told: total && status === 'running' ? told : '',
    about: total ? describeHops(total) : '',
    stat: <ToolStat tool={tool} keyName={KEY.toUpperCase()} how="You can also just tap a hen." icon={(there) => <HopIcon left={there} />} />,
  };
}

/** Up and down again, over a bit of ground. */
const HopIcon = ({ left }: { left: boolean }) => (
  <svg width={20} height={20} viewBox="0 0 20 20" aria-hidden className={left ? 'hopper hopper-left' : 'hopper'}>
    <path className="hopper-arc" d="M3.5 14.5C5 3 13 3 15.5 12.5" />
    <path className="hopper-arc" d="M12.2 10.6l3.4 2.4 1.6-3.8" />
    <path className="hopper-ground" d="M1.5 17.5h17" />
  </svg>
);
