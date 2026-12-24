import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { Throttle, canHurry } from '../game/speed';
import type { Attempt } from '../game/undo';
import { FastIcon } from './icons';
import { isPaused } from './modal';

/** Keys pressed in a dialog are for the dialog. So is every key under a sheet, wherever the focus went. */
export const inDialog = (e: KeyboardEvent) =>
  isPaused() || (e.target instanceof Element && e.target.closest('dialog, [role="dialog"], [role="alertdialog"]') !== null);

/**
 * Making time go faster, with the F key or the button that gets the result. `active` is whether anything is going
 * on that could be hurried; when there no longer is, or another attempt takes over, it goes off by itself.
 * The frame loop reads `fastRef`.
 */
export function useFastForward(game: Attempt, active: boolean, fastRef: RefObject<boolean>) {
  const [on, setOn] = useState(false);
  const [throttle] = useState(
    () =>
      new Throttle((now) => {
        fastRef.current = now;
        setOn(now);
      }),
  );

  // Declared before the shortcuts, so that every change of attempt starts at normal speed.
  useEffect(() => () => throttle.off(), [throttle, game, active]);

  useEffect(() => {
    if (!active) return;
    const isF = (e: KeyboardEvent) => e.key === 'f' || e.key === 'F';
    const onDown = (e: KeyboardEvent) => {
      if (!isF(e) || e.repeat || e.metaKey || e.ctrlKey || e.altKey || inDialog(e) || !canHurry(game)) return;
      throttle.press(performance.now());
    };
    const onUp = (e: KeyboardEvent) => isF(e) && throttle.release(performance.now());
    // The release may well go to another window, so none is waited for.
    const off = () => throttle.off();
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
  }, [active, game, throttle]);

  return { on, active, throttle, can: () => active && canHurry(game) };
}

/** Hold it to hurry things along, or tap it to keep them hurrying. */
export function FastForwardButton({ fast: { on, active, throttle, can } }: { fast: ReturnType<typeof useFastForward> }) {
  /** Whether the click to come is the end of a press that has been dealt with. */
  const pressed = useRef(false);
  const letUp = (e: ReactPointerEvent<HTMLButtonElement>, end: () => void) => {
    if (e.isPrimary) end();
  };
  return (
    <button
      className={`btn btn-fast${on ? ' btn-on' : ''}`}
      aria-pressed={on}
      // Not `disabled`, which would drop the keyboard focus whenever the board settles.
      aria-disabled={!active}
      aria-label="Fast-forward"
      title="Fast-forward (F): hold it, or tap to keep it on"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        pressed.current = true;
        if (!can()) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        throttle.press(performance.now());
      }}
      onPointerUp={(e) => letUp(e, () => throttle.release(performance.now()))}
      onPointerCancel={(e) => {
        pressed.current = false;
        letUp(e, () => throttle.off());
      }}
      // A press that was dealt with is followed by a click. Keyboards and screen readers send nothing but the click.
      onClick={(e) => {
        const dealtWith = pressed.current && e.detail !== 0;
        pressed.current = false;
        if (!dealtWith && (on || can())) throttle.toggle();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <FastIcon on={on} />
      <span className="btn-label">Fast</span>
    </button>
  );
}
