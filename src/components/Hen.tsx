import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { currentOutfit, subscribeOutfit, type Item, type Outfit } from '../game/flock';
import { OVERHANG, paintHat, paintHen } from '../game/render/hen';
import { MAX_DPR } from '../game/render/theme';

/** What the hen is wearing now. */
export function useOutfit(): Outfit {
  return useSyncExternalStore(subscribeOutfit, currentOutfit);
}

/** The outfit with one item swapped in. */
export function withItem(outfit: Outfit, item: Item): Outfit {
  return item.kind === 'breed' ? { ...outfit, breed: item.id } : { ...outfit, hat: item.id };
}

/** The picture is a square this many hen radii across: her body, a hat's overhang and a hairline of air. */
const FRAME = 2.16 + OVERHANG;
const FOOT = 1.08;

interface Props {
  outfit: Outfit;
  /** Width in CSS pixels it is painted for. Stylesheets may scale it a little either way. */
  size: number;
  /** Show only a dark shape of something not unlocked yet: the whole hen, or just the hat. */
  shadow?: 'breed' | 'hat';
  className?: string;
  /** Text alternative. Without one the picture is decoration. */
  label?: string;
}

/**
 * A picture of the hen, painted by the same code that paints her on the board. It is a canvas and
 * not an <img> made from one, because browsers that resist fingerprinting scramble what is read back.
 */
export function HenPicture({ outfit, size, shadow, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { breed, hat } = outfit;

  useLayoutEffect(() => {
    const canvas = ref.current!;
    const px = Math.round(size * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    canvas.width = px;
    canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = px / FRAME;
    ctx.setTransform(s, 0, 0, -s, px / 2, px - FOOT * s);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (shadow === 'hat') paintHat(ctx, 1, hat);
    else paintHen(ctx, 1, { breed, hat });
    if (shadow) {
      // Darken only what was painted. A hint of a breed's pattern shows through; that is the tease.
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = shadow === 'hat' ? '#24140c' : 'rgba(36, 20, 12, 0.85)';
      ctx.fillRect(-FRAME, -FRAME, FRAME * 2, FRAME * 2);
    }
  }, [breed, hat, size, shadow]);

  return (
    <canvas ref={ref} className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label} />
  );
}

/** The player's hen, as she looks out of the barn. */
export function Mascot() {
  return <HenPicture className="mascot" outfit={useOutfit()} size={80} />;
}
