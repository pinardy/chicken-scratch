import type { ReactNode } from 'react';

/** What stands along the road, cut from paper: something to the left and something to the right of the boss of each leg. */

const Tree = ({ x, y, s = 1, leaf = '#4f8f3e' }: { x: number; y: number; s?: number; leaf?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-3 0V-16H3V0z" fill="#7a4a26" />
    <path d="M0-52c11 0 13 9 11 13 8 3 8 16-2 19-6 3-13 3-18 0-10-3-10-16-2-19-2-4 0-13 11-13z" fill={leaf} />
  </g>
);

const Fence = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y}v-15M${x + 13} ${y}v-15M${x + 26} ${y}v-15M${x - 5} ${y - 11}h36M${x - 5} ${y - 5}h36`} stroke="#fff6e3" strokeWidth="3" strokeLinecap="round" fill="none" />
);

const Pot = ({ x, y, ink }: { x: number; y: number; ink: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-13 0c-4-8-4-17 4-21h18c8 4 8 13 4 21z" fill="#fff6e3" />
    <path d="M-15-8c0 3 1 6 2 8h26c1-2 2-5 2-8z" fill={ink} />
    <path d="M-10-27h20v6h-20z" fill="#5a3421" />
  </g>
);

const Fire = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-34c3 9 14 13 11 25-1 6-6 9-11 9s-10-3-11-9c-2-7 4-9 4-15 3 1 4 3 5 5 2-4 3-9 2-15z" fill="#f0913a" />
    <path d="M0-18c2 5 6 7 5 12-1 4-3 6-5 6s-5-2-5-6c0-5 4-7 5-12z" fill="#ffe08a" />
    <path d="m-16 1 30-6M-14-5l30 6" stroke="#5a3421" strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Cloud = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <path transform={`translate(${x} ${y})`} d="M-24 10c-12 0-12-16 0-16 1-14 20-17 26-6 10-6 21 2 19 11 9 2 7 11-1 11z" fill={fill} />
);

const LANDS: Record<string, [ReactNode, ReactNode]> = {
  yard: [
    <>
      <Tree x={28} y={76} />
      <Fence x={50} y={84} />
    </>,
    <>
      <Fence x={14} y={80} />
      <Tree x={70} y={84} s={1.2} leaf="#5e9c43" />
    </>,
  ],
  ink: [
    <>
      <Pot x={26} y={72} ink="#d6496b" />
      <Pot x={62} y={84} ink="#3f7fb5" />
    </>,
    <>
      <Pot x={40} y={84} ink="#5e9c43" />
      <path d="m62 84 22-48 7 3-22 48-9 5z" fill="#f0c24f" />
      <path d="m62 84-2 8 9-5z" fill="#2b1a12" />
      <path d="m84 36 3-7 7 3-3 7z" fill="#d6496b" />
    </>,
  ],
  pond: [
    <>
      <path d="M4 74c10-14 34-14 46-9s34-2 40 9-14 15-44 15S-3 84 4 74z" fill="#bfe3ee" />
      <path d="M18 75c8-3 14 3 22 0M50 81c8-3 14 3 22 0" stroke="#fff6e3" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M78 66V40M85 68V46" stroke="#3c6b34" strokeWidth="3" strokeLinecap="round" />
      <path d="M78 46V34M85 52V41" stroke="#7a4a26" strokeWidth="6" strokeLinecap="round" />
    </>,
    <>
      <path d="M18 60h44l-6 16H25z" fill="#b5392c" />
      <path d="M40 58V24l18 28H40z" fill="#fff6e3" />
      <path d="M40 60V22" stroke="#5a3421" strokeWidth="3" />
      <path d="M6 76c12-6 20 4 32 0s20 4 32 0 14 2 20 0v10H6z" fill="#bfe3ee" />
    </>,
  ],
  machines: [
    <>
      <path d="m30 88 8-44h10l8 44z" fill="#fff6e3" />
      <path d="M43 42 20 18l8-6 20 26zM43 42l25-22 6 8-28 18zM43 42l23 24-8 6-20-26zM43 42 18 64l-6-8 28-18z" fill="#d9a04f" />
      <circle cx="43" cy="42" r="5" fill="#5a3421" />
    </>,
    <>
      <path d="M50 26l5 1 1 7 6 3 6-4 5 6-4 6 2 6 7 2v7l-7 2-2 6 4 6-5 5-6-4-6 3-1 7h-8l-1-7-6-3-6 4-5-5 4-6-3-6-7-2v-7l7-2 3-6-4-6 5-6 6 4 6-3 1-7z" fill="#d9a04f" />
      <circle cx="50" cy="56" r="10" fill="#5a3421" />
    </>,
  ],
  sparks: [
    <>
      <Fire x={36} y={84} />
      <path d="M62 86V56h26v30z" fill="#c98f4e" />
      <path d="M62 86V56h26v30zM62 56l26 30M62 86l26-30" fill="none" stroke="#5a3421" strokeWidth="3" strokeLinejoin="round" />
    </>,
    <>
      <path d="M40 84V44h18v40z" fill="#fff6e3" />
      <path d="M40 56l18-8v10l-18 8zM40 76l18-8v10l-18 6z" fill="#b5392c" />
      <path d="m38 45 11-20 11 20z" fill="#3f7fb5" />
      <path d="m40 70-9 14h9zM58 70l9 14h-9z" fill="#f0c24f" />
      <path d="m76 30 2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5zM22 40l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#ffe08a" />
    </>,
  ],
  weather: [
    <>
      <Cloud x={48} y={36} fill="#dfe6ea" />
      <path d="M50 48 36 68h10l-5 20 20-26H50l7-14z" fill="#f0c24f" />
    </>,
    <>
      <circle cx="48" cy="70" r="18" fill="#fff" />
      <circle cx="48" cy="42" r="12" fill="#fff" />
      <path d="M38 32h20v-3H54V18H42v11h-4z" fill="#2b1a12" />
      <path d="m49 42 13 3-13 2z" fill="#e2752a" />
      <path d="M44 39v.1M52 39v.1M48 62v.1M48 71v.1" stroke="#2b1a12" strokeWidth="4" strokeLinecap="round" />
    </>,
  ],
  neighbours: [
    <>
      <path d="M48 30c14 0 18 10 18 14 8 2 10 12 5 16 7 5 6 20-3 24H28c-9-4-10-19-3-24-5-4-3-14 5-16 0-4 4-14 18-14z" fill="#e0a43c" />
      <path d="M31 45h34M25 60h46" stroke="#a87c16" strokeWidth="3" />
      <path d="M41 84c0-16 14-16 14 0z" fill="#5a3421" />
      <path d="M80 34c4-3 8 1 5 4M14 48c4-3 8 1 5 4" stroke="#fff6e3" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M80 40h6M14 54h6" stroke="#2b1a12" strokeWidth="6" strokeLinecap="round" />
    </>,
    <>
      <ellipse cx="50" cy="62" rx="30" ry="19" fill="#eea6a4" />
      <path d="M32 74v13h9V76zM60 76v11h9V72z" fill="#d98583" />
      <path d="m70 44 12-8v15z" fill="#d98583" />
      <circle cx="75" cy="58" r="12" fill="#eea6a4" />
      <ellipse cx="83" cy="61" rx="6" ry="5" fill="#d98583" />
      <path d="M75 54v.1" stroke="#2b1a12" strokeWidth="4" strokeLinecap="round" />
      <path d="M20 58c-8-1-7-9-1-9s4 7-3 5" stroke="#d98583" strokeWidth="3" fill="none" strokeLinecap="round" />
    </>,
  ],
  beyond: [
    <>
      <circle cx="44" cy="44" r="22" fill="#ffeeb8" />
      <circle cx="37" cy="38" r="5" fill="#ecd48c" />
      <circle cx="51" cy="52" r="6.5" fill="#ecd48c" />
      <circle cx="51" cy="33" r="3" fill="#ecd48c" />
      <path d="M12 20v.1M82 24v.1M76 74v.1M18 78v.1M90 56v.1" stroke="#ffeeb8" strokeWidth="4" strokeLinecap="round" />
    </>,
    <>
      <path d="M34 90V34h32v56z" fill="#8f3c31" />
      <path d="m28 36 22-28 22 28z" fill="#d9a04f" />
      <circle cx="50" cy="48" r="9" fill="#fff6e3" />
      <path d="M50 43v5l4 3" stroke="#2b1a12" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M44 90V74c0-8 12-8 12 0v16z" fill="#2b1a12" />
      <path d="M14 30v.1M84 22v.1M88 60v.1" stroke="#ffeeb8" strokeWidth="4" strokeLinecap="round" />
    </>,
  ],
};

export function Scenery({ leg }: { leg: string }) {
  return (LANDS[leg] ?? []).map((picture, i) => (
    <svg className={`scenery scenery-${i ? 'right' : 'left'}`} viewBox="0 0 100 92" aria-hidden key={i}>
      {picture}
    </svg>
  ));
}

/** Where the road ends, with bunting out for whoever has done all of it. */
export const Barn = ({ decked }: { decked: boolean }) => (
  <svg className="journey-barn" viewBox="0 0 220 150" aria-hidden strokeLinejoin="round">
    <path d="M30 150V74l30-42 50-24 50 24 30 42v76z" fill="#b5392c" />
    <path d="M30 78 60 34l50-24 50 24 30 44" fill="none" stroke="#fff6e3" strokeWidth="9" strokeLinecap="round" />
    <path d="M76 150V88h68v62z" fill="#2b1a12" />
    <path d="M76 88h68v62H76z" fill="none" stroke="#fff6e3" strokeWidth="6" />
    <path d="M97 62c0-18 26-18 26 0v8H97z" fill="#2b1a12" stroke="#fff6e3" strokeWidth="5" />
    <path d="M54 150V88h22v62zM144 150V88h22v62z" fill="#8a5a2b" stroke="#fff6e3" strokeWidth="4" />
    {decked && (
      <>
        <path d="M34 80q38 24 76 4t76-4" fill="none" stroke="#2b1a12" strokeWidth="2" />
        {[
          [46, 86, '#f0c24f'],
          [66, 91, '#fff6e3'],
          [87, 89, '#7fc1d8'],
          [108, 84, '#f0c24f'],
          [129, 78, '#fff6e3'],
          [150, 76, '#7fc1d8'],
          [170, 78, '#f0c24f'],
        ].map(([x, y, fill]) => (
          <path d={`M${Number(x) - 7} ${y}h14l-7 14z`} fill={String(fill)} key={x} />
        ))}
      </>
    )}
  </svg>
);
