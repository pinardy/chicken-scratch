import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Attempt } from '../game/undo';
import { inDialog } from './FastForward';
import { useDeviceTilt } from './useDeviceTilt';
import { takesArrows } from './useLookAround';

type Side = -1 | 1;
const KEYS: Record<string, Side> = { ArrowLeft: -1, ArrowRight: 1 };
const NAMES = { [-1]: 'Tip left', 1: 'Tip right' } as const;

/**
 * Tipping the board, on levels where that can be done: with two buttons or the arrow keys, for as long as they are held, or by
 * tipping the phone. Of all that is held down, the last one counts, and any of it counts for more than the phone.
 * `onTouch` is called when the player starts to tip it.
 */
export function useTilt(game: Attempt, { over, onTouch }: { over: boolean; onTouch: () => void }) {
  const most = game.level.tilt ?? 0;
  const active = most > 0 && !over;
  /** What is held down, the latest last: pointers by number, keys by name. */
  const held = useRef<Array<{ by: string | number; side: Side }>>([]);
  const phone = useRef(0);
  const [side, setSide] = useState<Side | 0>(0);

  const live = useRef({ game, active, onTouch });
  live.current = { game, active, onTouch };
  const apply = useCallback(() => {
    const now = held.current.at(-1)?.side ?? 0;
    setSide(now);
    const { game: g } = live.current;
    g.tip(now ? now * (g.level.tilt ?? 0) : phone.current);
  }, []);

  const press = useCallback(
    (by: string | number, to: Side) => {
      if (!live.current.active) return;
      held.current = [...held.current.filter((h) => h.by !== by), { by, side: to }];
      apply();
      live.current.onTouch();
    },
    [apply],
  );
  const release = useCallback(
    (by?: string | number) => {
      const left = by === undefined ? [] : held.current.filter((h) => h.by !== by);
      if (left.length === held.current.length) return;
      held.current = left;
      apply();
    },
    [apply],
  );
  const isHeld = useCallback((by: string | number) => held.current.some((h) => h.by === by), []);

  const device = useDeviceTilt(
    most,
    useCallback(
      (angle: number) => {
        phone.current = angle;
        apply();
      },
      [apply],
    ),
  );

  // Another attempt has to be told how the board is held.
  useEffect(() => {
    if (most) apply();
  }, [game, most, apply]);
  useEffect(() => {
    if (!active) release();
  }, [active, release]);

  useEffect(() => {
    if (!most) return;
    const onDown = (e: KeyboardEvent) => {
      const to = KEYS[e.key];
      if (!to || !live.current.active || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || inDialog(e) || takesArrows(e.target)) return;
      e.preventDefault();
      if (!e.repeat) press(e.key, to);
    };
    const onUp = (e: KeyboardEvent) => KEYS[e.key] && release(e.key);
    // The release may well go to another window, so none is waited for.
    const off = () => release();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', off);
    document.addEventListener('visibilitychange', off);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', off);
      document.removeEventListener('visibilitychange', off);
    };
  }, [most, press, release]);

  return useMemo(() => ({ most, active, side, press, release, isHeld, device }), [most, active, side, press, release, isHeld, device]);
}

type Tilting = ReturnType<typeof useTilt>;

/** A board on a peg, one side down, and an arrow that says which. */
const TipIcon = ({ side }: { side: Side }) => (
  <svg width={34} height={26} viewBox="0 0 34 26" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={side < 0 ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M4 7.5 27 17" strokeWidth={3.4} />
    <path d="M15.5 13.5 12 22h7z" fill="currentColor" strokeWidth={1.6} />
    <path d="M22 4.5c4.2 0 7 2 8 5.5M26.8 8.6 30.2 10.2 32 6.9" />
  </svg>
);

const PhoneIcon = () => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="6.5" y="3" width="7.5" height="13" rx="1.6" transform="rotate(14 10 10)" />
    <path d="M2.5 7.5c-.7 2-.5 4 .6 5.8M17.5 12.5c.7-2 .5-4-.6-5.8" />
  </svg>
);

function TipButton({ tilt: { active, side: now, press, release, isHeld }, side }: { tilt: Tilting; side: Side }) {
  /** Whether the click to come is the end of a press that has been dealt with. */
  const pressed = useRef(false);
  const key = `button${side}`;
  const on = now === side;
  return (
    <button
      className={`btn tilt-btn${on ? ' tilt-btn-on' : ''}`}
      aria-label={NAMES[side]}
      aria-pressed={on}
      // Not `disabled`, which would drop the keyboard focus when the level is over.
      aria-disabled={!active}
      title={`${NAMES[side]} (${side < 0 ? 'Left' : 'Right'} arrow key): hold it`}
      // Not only the first finger: the other hand may be drawing.
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pressed.current = true;
        if (e.currentTarget.isConnected) e.currentTarget.setPointerCapture(e.pointerId);
        press(e.pointerId, side);
      }}
      onPointerUp={(e) => release(e.pointerId)}
      onPointerCancel={(e) => {
        pressed.current = false;
        release(e.pointerId);
      }}
      onLostPointerCapture={(e) => release(e.pointerId)}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!e.repeat) press(key, side);
      }}
      onKeyUp={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        release(key);
      }}
      onBlur={() => release(key)}
      // A screen reader sends nothing but the click, and has no way to hold on: once to tip it, and again to level it.
      onClick={(e) => {
        const dealtWith = pressed.current && e.detail !== 0;
        pressed.current = false;
        if (dealtWith) return;
        if (isHeld(key)) release(key);
        else press(key, side);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <TipIcon side={side} />
      <span className="btn-label">{NAMES[side]}</span>
    </button>
  );
}

export function TiltControls({ tilt }: { tilt: Tilting }) {
  if (!tilt.most) return null;
  const { offered, on, note, toggle } = tilt.device;
  return (
    <div className="tilt" role="group" aria-label="Tip the board">
      <TipButton tilt={tilt} side={-1} />
      {offered && (
        <button className={`btn tilt-phone${on ? ' btn-on' : ''}`} role="switch" aria-checked={on} aria-label="Tilt the phone" onClick={() => void toggle()}>
          <PhoneIcon />
          <span>
            Tilt the phone<span className="tilt-state">{on ? 'On' : 'Off'}</span>
          </span>
        </button>
      )}
      <TipButton tilt={tilt} side={1} />
      <p className="hidden-text" role="status">
        {note}
      </p>
    </div>
  );
}
