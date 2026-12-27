import { useLayoutEffect, useRef, type PointerEvent } from 'react';
import { TOYS } from '../../free/toys';
import { CATALOG, type Kind } from '../../editor/catalog';
import { FlipIcon, MudIcon, PondIcon } from '../editor/icons';
import { paintPiece } from '../editor/scene';

/** A press that travels no further than this many pixels is a tap. */
const SLACK = 10;

interface Props {
  /** There is no more of these to be had. */
  isOut: (kind: Kind) => boolean;
  water: boolean;
  mud: boolean;
  upside: boolean;
  onTap: (kind: Kind) => void;
  onWater: () => void;
  onMud: () => void;
  onUpside: () => void;
  /** One has been pulled out of the box. From here on the board follows the pointer. False if there is none. */
  onTake: (kind: Kind, e: PointerEvent<HTMLElement>) => boolean;
  onCarry: (e: PointerEvent<HTMLElement>) => void;
  onDrop: (e: PointerEvent<HTMLElement>, keep: boolean) => void;
}

function Picture({ kind }: { kind: Kind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => paintPiece(ref.current!, kind, 44), [kind]);
  return <canvas ref={ref} aria-hidden />;
}

/** The box of toys: everything the level editor has. Tap one to drop it in, or drag it to where it should go. */
export function ToyShelf({ isOut, water, mud, upside, onTap, onWater, onMud, onUpside, onTake, onCarry, onDrop }: Props) {
  const press = useRef<{ id: number; x: number; y: number; taken: boolean } | null>(null);
  /** The click at the end of a drag is not a tap. */
  const dragged = useRef(false);

  const end = (e: PointerEvent<HTMLElement>, keep: boolean) => {
    const p = press.current;
    if (p?.id !== e.pointerId) return;
    press.current = null;
    if (p.taken) onDrop(e, keep);
  };

  return (
    <ul className="palette toy-shelf" aria-label="Toys">
      {TOYS.map((kind) => (
        <li key={kind}>
          <button
            type="button"
            className="palette-item"
            // Not `disabled`: a tap on it says why there is none.
            aria-disabled={isOut(kind)}
            onPointerDown={(e) => {
              dragged.current = false;
              if (press.current || !e.isPrimary || e.button !== 0) return;
              press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, taken: false };
              // Touch does this by itself. A mouse would lose the button on the way to the board.
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const p = press.current;
              if (p?.id !== e.pointerId) return;
              if (!p.taken && !dragged.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLACK) {
                dragged.current = true;
                p.taken = onTake(kind, e);
              }
              if (p.taken) onCarry(e);
            }}
            onPointerUp={(e) => end(e, true)}
            // The browser has taken over, to scroll the shelf.
            onPointerCancel={(e) => end(e, false)}
            onClick={() => !dragged.current && onTap(kind)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Picture kind={kind} />
            <span>{CATALOG[kind].label}</span>
          </button>
        </li>
      ))}
      <li>
        <button type="button" className="palette-item" aria-pressed={water} onClick={onWater}>
          <PondIcon />
          <span>Water</span>
        </button>
      </li>
      <li>
        <button type="button" className="palette-item" aria-pressed={mud} onClick={onMud}>
          <MudIcon />
          <span>Mud</span>
        </button>
      </li>
      <li>
        <button type="button" className="palette-item" aria-pressed={upside} onClick={onUpside}>
          <FlipIcon />
          <span>Upside down</span>
        </button>
      </li>
    </ul>
  );
}
