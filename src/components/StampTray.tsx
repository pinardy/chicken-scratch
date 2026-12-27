import { useEffect, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { inkLook } from '../game/render/theme';
import { stampLine, stampName, turnText } from '../game/stamps';
import { DOT_R, STROKE_W } from '../game/stroke';
import type { InkChoice, StampId } from '../game/types';
import type { Attempt } from '../game/undo';
import { INK_INSET } from '../game/render/theme';
import { ECHO, type StampsInHand } from './useStamps';

/** How long a turn button has to be held down before it goes on by itself, and how fast it does then (ms). */
const HOLD = 380;
const REPEAT = 130;

/** The long ones are shown on a slant, or there would be nothing left of the rest at the same scale. */
const SLANT: Partial<Record<StampId, number>> = { pole: 40, stick: 40 };
/** Metres across a picture. */
const ACROSS = 2.9;

/** A small picture of a shape, in the ink it will be made of. */
export function StampPicture({ id, ink = 'normal', size = 40 }: { id: StampId; ink?: InkChoice; size?: number }) {
  const { edge, fill, shine } = inkLook(ink);
  const shrink = id === 'pole' ? 0.75 : 1;
  const line = stampLine({ id, at: [0, 0], turn: SLANT[id] ?? 0 }).map(([x, y]) => [x * shrink, y * shrink]);
  const ys = line.map((p) => p[1]);
  const mid = (Math.max(...ys) + Math.min(...ys)) / 2;
  // Thicker than life: it is a sign, and a small one.
  const fat = 1.9;
  const path = `M${line.map(([x, y]) => `${x.toFixed(3)} ${(mid - y).toFixed(3)}`).join('L')}`;
  return (
    <svg className="stamp-picture" width={size} height={size} viewBox={`${-ACROSS / 2} ${-ACROSS / 2} ${ACROSS} ${ACROSS}`} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {line.length === 1 ? (
        <>
          <circle r={DOT_R * 1.7} fill={edge} />
          <circle r={DOT_R * 1.7 - INK_INSET * 0.8} fill={fill} />
        </>
      ) : (
        <>
          <path d={path} stroke={edge} strokeWidth={STROKE_W * fat} />
          <path d={path} stroke={fill} strokeWidth={(STROKE_W - INK_INSET) * fat} />
          {shine && <path d={path} stroke={shine.color} strokeWidth={shine.width * fat} strokeDasharray={shine.dash.map((n) => n * fat).join(' ')} />}
        </>
      )}
    </svg>
  );
}

const TurnIcon = ({ way }: { way: 1 | -1 }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={way < 0 ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M5 9.5A8 8 0 1 1 4.6 15" />
    <path d="M4.2 4.2 5 9.8l5.4-1" />
  </svg>
);
const DropIcon = ({ fits }: { fits: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {fits ? <path d="M10 2.5v10M5.5 8.5 10 13l4.5-4.5M3.5 17.5h13" /> : <path d="M10 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 0 0 0-14.8zM4.9 4.9l10.2 10.2" />}
  </svg>
);
const BackInIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" />
  </svg>
);

/**
 * Acts as the finger comes up. Some browsers leave out the click of a tap that follows close on a drag, which is just what happens here:
 * drag it there, drop it.
 */
function useTap(act: () => void, dealt: RefObject<number>) {
  const down = useRef(false);
  return {
    onPointerDown: (e: ReactPointerEvent) => void (down.current = e.isPrimary && e.button === 0),
    onPointerCancel: () => void (down.current = false),
    onPointerUp: (e: ReactPointerEvent) => {
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
      const on = down.current && e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
      down.current = false;
      if (!on) return;
      dealt.current = e.timeStamp;
      act();
    },
    // The one that belongs to that, or one from the keyboard or a screen reader.
    onClick: (e: ReactMouseEvent) => void (e.timeStamp - dealt.current > ECHO && act()),
  };
}

/** Turns a step for a click, and goes on turning for as long as it is held down. */
function TurnButton({ way, turn, off, dealt }: { way: 1 | -1; turn: (way: 1 | -1) => void; off: boolean; dealt: RefObject<number> }) {
  const latest = useRef(turn);
  latest.current = turn;
  const timer = useRef(0);
  const down = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const up = (e: ReactPointerEvent) => {
    stop();
    if (down.current) dealt.current = e.timeStamp;
    down.current = false;
  };
  const again = () => {
    latest.current(way);
    timer.current = window.setTimeout(again, REPEAT);
  };
  const onPointerDown = (e: ReactPointerEvent) => {
    if (off || !e.isPrimary || e.button !== 0) return;
    stop();
    down.current = true;
    turn(way);
    timer.current = window.setTimeout(again, HOLD);
  };
  return (
    <button
      type="button"
      className="btn stamp-turn"
      aria-disabled={off}
      aria-label={way > 0 ? 'Turn left' : 'Turn right'}
      title={way > 0 ? 'Turn left (Q)' : 'Turn right (E)'}
      onPointerDown={onPointerDown}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      // A press has done its work already. Keyboards and screen readers send nothing but the click.
      onClick={(e) => e.timeStamp - dealt.current > ECHO && !off && turn(way)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <TurnIcon way={way} />
    </button>
  );
}

interface Props {
  game: Attempt;
  hands: StampsInHand;
  ink: InkChoice;
  /** The one that a hint is about. */
  wanted?: StampId;
}

/** The shapes there are to put in place on levels with `stamps`, and what there is to do with the one in hand. */
export function StampTray({ game, hands, ink, wanted }: Props) {
  const { kinds, dealt, held, fits, told, disabled, turnBy, drop, putBack, onTrayDown, onTrayClick } = hands;
  const dropping = useTap(drop, dealt);
  const puttingBack = useTap(putBack, dealt);
  if (!kinds) return null;
  const { left, tray } = game.stamps!;
  const count = (list: readonly StampId[], id: StampId) => list.filter((k) => k === id).length;
  // Where there is a choice of inks the numbers are for those.
  const keys = game.inks.length < 2;
  return (
    <div className="stamps" data-held={(held && !held.dragging) || undefined}>
      <div className="stamp-tray" role="group" aria-label="Shapes to put in place">
        {kinds.map((id, i) => {
          const [n, all] = [count(left, id), count(tray, id)];
          return (
            <button
              key={id}
              type="button"
              className={`stamp${wanted === id && !held ? ' btn-nudge' : ''}`}
              aria-pressed={held?.id === id}
              // Not `disabled`, which would drop the keyboard focus.
              aria-disabled={disabled || n === 0}
              aria-label={`${stampName(id)}, ${n} left`}
              title={`${stampName(id)}${keys ? ` (${i + 1})` : ' (T for the next)'}`}
              onPointerDown={(e) => onTrayDown(id, e)}
              onClick={(e) => onTrayClick(id, e.timeStamp)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <StampPicture id={id} ink={ink} />
              {all > 1 && n > 0 && (
                <span className="stamp-count" aria-hidden>
                  ×{n}
                </span>
              )}
              {keys && <kbd aria-hidden>{i + 1}</kbd>}
            </button>
          );
        })}
      </div>
      <div className="stamp-tools" role="group" aria-label={held ? `${stampName(held.id)} in hand` : 'Nothing in hand'}>
        <TurnButton way={1} dealt={dealt} turn={turnBy} off={!held || !turnText(held.id, 0)} />
        <button type="button" className={`btn ${fits ? 'btn-primary' : 'stamp-no-room'} stamp-drop`} aria-disabled={!fits} title="Drop it (Enter)" {...dropping}>
          <DropIcon fits={fits} />
          {fits ? 'Drop it' : 'No room'}
        </button>
        <TurnButton way={-1} dealt={dealt} turn={turnBy} off={!held || !turnText(held.id, 0)} />
        <button type="button" className="btn stamp-back" aria-label="Back in the tray" title="Back in the tray (Esc)" {...puttingBack}>
          <BackInIcon />
        </button>
      </div>
      <p className="hidden-text" role="status">
        {told}
      </p>
    </div>
  );
}

/** What the board's note says on these levels. Undefined where the usual one will do, and null for none. */
export function stampNote({ level, status, stamps, slings, flags, eraser, knife }: Attempt, { held }: StampsInHand, hud: { shapes: number; waiting: boolean; settled: boolean }): string | null | undefined {
  if (!stamps) return undefined;
  const pinned = level.pins !== undefined;
  if (held) {
    if (hud.shapes || (held.moved && held.grip === 'touch')) return null;
    if (held.grip === 'touch') return 'Drag it where you want it, and turn it. Nothing drops until you say so.';
    return held.grip === 'mouse' ? 'Click to drop it. The wheel turns it, and so do Q and E.' : 'The arrow keys move it, Q and E turn it, and Enter drops it.';
  }
  if (hud.waiting) return pinned ? 'Held still. Place or pin what you like, then press Let\u00a0go.' : stamps.left.length ? 'Held still. Put\u00a0one\u00a0in,\u00a0or' : 'Held still.';
  if (status === 'ready' && !hud.shapes) return level.intro ?? (pinned ? 'Everything stays put until you let go. Pick a shape from the tray first.' : 'Pick a shape from the tray. Nothing moves until it lands.');
  if (!hud.settled || slings?.loaded || flags?.reached || eraser?.left || knife?.left) return undefined;
  return stamps.left.length ? 'Everything has settled. Put in another shape, undo the last, or restart.' : 'That was the last one. Undo to get it back, or restart.';
}
