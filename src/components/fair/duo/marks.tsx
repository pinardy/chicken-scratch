import { useLayoutEffect, useRef } from 'react';
import type { Hand } from '../../../fair/duo/duoGame';
import { PENS, type Pen } from '../../../fair/duo/pens';
import { MAX_DPR } from '../../../game/render/theme';
import { paintFox } from '../../../game/render/yard';
import { HenPicture, useOutfit } from '../../Hen';

/** The mark of a pen, as it is on everything that pen draws. */
export function PenMark({ pen, size = 26 }: { pen: Pen; size?: number }) {
  const { color, pale, mark } = PENS[pen];
  return (
    <svg className="duo-mark" width={size} height={size} viewBox="0 0 34 34" aria-hidden>
      <circle cx="17" cy="17" r="15.5" fill={pale} stroke={color} strokeWidth="3" />
      <path transform="translate(5 5)" d={mark} fill={color} />
    </svg>
  );
}

/** Who somebody is in this round: the first hand is the fox. */
export function RolePicture({ hand, size }: { hand: Hand; size: number }) {
  const outfit = useOutfit();
  return hand ? <HenPicture outfit={outfit} size={size} className="duo-role" /> : <FoxPicture size={size} />;
}

function FoxPicture({ size }: { size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const px = Math.round(size * Math.min(window.devicePixelRatio || 1, MAX_DPR));
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = px / 1.12;
    ctx.setTransform(s, 0, 0, -s, px / 2, px * 0.62);
    ctx.lineJoin = ctx.lineCap = 'round';
    paintFox(ctx, { def: { id: 'fox', shape: { kind: 'fox', w: 1 }, x: 0, y: 0 }, walked: 0, dir: 1 } as Parameters<typeof paintFox>[1]);
  }, [size]);
  return <canvas ref={ref} className="duo-role" aria-hidden />;
}

/** From one to the other. */
export const HandOverIcon = () => (
  <svg width={20} height={20} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 7h13l-3.5-3.5M17 13H4l3.5 3.5" />
  </svg>
);
