import type { ReactNode } from 'react';
import { stickerOf, type PageId } from '../../stickers/list';

/*
 * The stickers, drawn in code: flat paper shapes in the game's colours with the dark edge of its ink, on a die-cut backing.
 * Each page of the book has a backing of its own shape, so a sticker's page can be told without its colour.
 *
 * Everything is on a 64 by 64 sheet, and a picture keeps within the middle 40 or so of it. Colours are given as plain
 * attributes, so that the stylesheet can take them away again for a sticker that is still to be earned.
 */

const O = '#2b1a12';
const CREAM = '#fff6e3';
const RED = '#b5392c';
const STRAW = '#f0c24f';
const ORANGE = '#e8852b';
const WOOD = '#cf9558';
const TIMBER = '#8a5a2b';
const SKY = '#b9e3f3';
const BLUE = '#6dbde6';
const GRASS = '#58a546';
const STEEL = '#aab3b8';
const SLATE = '#463f4d';
const VIOLET = '#8f5bd0';
const PINK = '#f4719f';

/** The outline of each page's backing, and the colour of its field. */
const BACKINGS: Record<PageId, { d: string; field: string }> = {
  // A coin.
  firsts: { d: 'M32 4a28 28 0 1 1 0 56a28 28 0 1 1 0-56z', field: STRAW },
  // A shield.
  skill: { d: 'M32 4 55 11v19c0 15-10 24-23 30C19 54 9 45 9 30V11z', field: '#9fd3ea' },
  // A bottle top: a ring of sixteen scallops.
  mischief: { d: scallops(16, 28, 25), field: '#f5a3bd' },
  // A ticket, with a bite out of either end.
  fair: { d: 'M10 10h44a4 4 0 0 1 4 4v11a7 7 0 0 0 0 14v11a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V39a7 7 0 0 0 0-14V14a4 4 0 0 1 4-4z', field: '#c9503f' },
  // A hexagon, like a road sign.
  haul: { d: 'M32 3.5 56.5 17.5v29L32 60.5 7.5 46.5v-29z', field: '#a3d389' },
};

function scallops(n: number, out: number, dip: number): string {
  const at = (r: number, turn: number) => `${(32 + r * Math.sin(turn * 2 * Math.PI)).toFixed(1)} ${(32 - r * Math.cos(turn * 2 * Math.PI)).toFixed(1)}`;
  let d = `M${at(dip, 0)}`;
  for (let i = 0; i < n; i++) d += `Q${at(out + 2, (i + 0.5) / n)} ${at(dip, (i + 1) / n)}`;
  return `${d}z`;
}

/** A line as the game draws ink: cream with a dark edge. */
const Ink = ({ d, w = 3.2, fill = CREAM, edge = O }: { d: string; w?: number; fill?: string; edge?: string }) => (
  <>
    <path d={d} fill="none" stroke={edge} strokeWidth={w + 3} />
    <path d={d} fill="none" stroke={fill} strokeWidth={w} />
  </>
);

/** The hen's head, facing right. About 20 across at size 1. */
const Hen = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-5-7c-1-5 3-6 4-3 1-4 5-4 5 0 2-2 5 0 3 4z" fill={RED} />
    <circle r="9" fill={CREAM} />
    <path d="M8-2.5 13.5 0 8 2.5z" fill={ORANGE} />
    <path d="M7 3.5c2.5 1.5 2 4.5-.5 5.5" fill={RED} />
    <circle cx="3.5" cy="-2" r="1.4" fill={O} stroke="none" />
  </g>
);

const star = (cx: number, cy: number, r: number, points = 5, inner = 0.45): string =>
  Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points;
    const q = i % 2 ? r * inner : r;
    return `${(cx + q * Math.sin(a)).toFixed(1)},${(cy - q * Math.cos(a)).toFixed(1)}`;
  }).join(' ');

const Star = ({ x, y, r = 5, fill = STRAW }: { x: number; y: number; r?: number; fill?: string }) => <polygon points={star(x, y, r)} fill={fill} />;
/** A glint with four points. */
const Glint = ({ x, y, r = 4 }: { x: number; y: number; r?: number }) => <polygon points={star(x, y, r, 4, 0.3)} fill={CREAM} />;

const heart = (x: number, y: number, s: number) => `M${x} ${y + 5 * s}C${x - 10 * s} ${y - 2 * s} ${x - 5 * s} ${y - 9 * s} ${x} ${y - 3.5 * s}C${x + 5 * s} ${y - 9 * s} ${x + 10 * s} ${y - 2 * s} ${x} ${y + 5 * s}z`;

const Pencil = ({ x, y, turn, body = STRAW, long = 20 }: { x: number; y: number; turn: number; body?: string; long?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <path d={`M6-3.2H${long}v6.4H6z`} fill={body} />
    <path d={`M${long}-3.2h3.5v6.4H${long}z`} fill={PINK} />
    <path d="M6-3.2 0 0l6 3.2z" fill={CREAM} />
    <path d="M2.2-1.2 0 0l2.2 1.2z" fill={O} />
  </g>
);

const MOTIFS: Record<string, ReactNode> = {
  // ------------------------------------------------------------ first steps
  'first-win': (
    <>
      <Ink d="M13 42c2-12 9-12 10-3s8 7 10-2" />
      <Pencil x={33} y={37} turn={-48} />
    </>
  ),
  'first-daily': (
    <>
      <path d="M40 12v5M26 18l3.5 3.5M54 18l-3.5 3.5M21 31h5M54 31h5" fill="none" />
      <path d="M28 42a12 12 0 0 1 24 0z" fill={ORANGE} />
      <Hen x={24} y={36} s={0.85} />
      <path d="M10 42h44v7H10z" fill={GRASS} />
    </>
  ),
  'first-fair': (
    <>
      <path d="M32 15V8" fill="none" />
      <path d="M32 8l8 2.5-8 2.5z" fill={CREAM} />
      <path d="M17 27h3.5v22H17zM43.5 27H47v22h-3.5z" fill={WOOD} />
      <path d="M14 40h36v8H14z" fill={WOOD} />
      <path d="M17 15h30l5 12H12z" fill={RED} />
      <path d="M25 15h6.5l-1 12H22zM39 15h-6.5l1 12H42z" fill={CREAM} />
      <path d="M12 27a3.3 3.3 0 0 0 6.667 0a3.3 3.3 0 0 0 6.667 0a3.3 3.3 0 0 0 6.667 0a3.3 3.3 0 0 0 6.667 0a3.3 3.3 0 0 0 6.667 0a3.3 3.3 0 0 0 6.667 0z" fill={CREAM} />
    </>
  ),
  'own-level': (
    <>
      <path d="M11 39h42v9H11z" fill={WOOD} />
      <circle cx="16" cy="43.5" r="1.2" fill={CREAM} />
      <circle cx="48" cy="43.5" r="1.2" fill={CREAM} />
      <g transform="translate(34 30) rotate(35)">
        <path d="M-2.2-8h4.4v26h-4.4z" fill={TIMBER} />
        <path d="M-10-15h17l4 3.5-4 3.5h-17z" fill={STEEL} />
      </g>
    </>
  ),
  replay: (
    <>
      <Ink d="M17.5 32a14.5 14.5 0 1 0 5-11" />
      <Ink d="M17.5 14v8.5H26" />
      <path d="M27.5 25.5v13l11-6.5z" fill={RED} />
    </>
  ),
  'toy-box': (
    <>
      <circle cx="24" cy="26" r="7" fill={RED} />
      <path d="M33 16.5l10 2-2 10-10-2z" fill={BLUE} />
      <Star x={38} y={34} r={5} />
      <path d="M15 34l4-6h26l4 6z" fill={TIMBER} />
      <path d="M14 34h36v16H14z" fill={WOOD} />
      <path d="M14 42h36" fill="none" />
    </>
  ),
  'leg-one': (
    <>
      <Ink d="M14 52c2-9 22-6 20-15s-8-6-5-13" w={5} fill="#f3e4bb" />
      <path d="M14.5 50c2-7 21-5 19.5-13" fill="none" stroke={O} strokeWidth="1" strokeDasharray="2.5 3" />
      <path d="M43 44V16" fill="none" />
      <path d="M43 16l11 4-11 4.5z" fill={RED} />
    </>
  ),

  // ----------------------------------------------------------- clever clucks
  'one-dot': (
    <>
      <circle cx="32" cy="32" r="15" fill="none" stroke={RED} strokeWidth="2.2" strokeDasharray="4 4" />
      <circle cx="32" cy="32" r="7.5" fill={CREAM} strokeWidth="3" />
    </>
  ),
  'short-lines': (
    <>
      <Ink d="M15 27l7-6" />
      <Ink d="M28 20h8" />
      <Ink d="M42 21l7 6" />
      <path d="M11 36h42v10H11z" fill={STRAW} />
      <path d="M16 36v4M21 36v6M26 36v4M31 36v6M36 36v4M41 36v6M46 36v4" fill="none" strokeWidth="1.2" />
    </>
  ),
  blink: (
    <>
      <path d="M29 12h6v6h-6z" fill={TIMBER} />
      <path d="M43 20l3-3" fill="none" strokeWidth="3" />
      <circle cx="32" cy="34" r="15" fill={CREAM} />
      <path d="M32 34V22a12 12 0 0 1 8.5 3.5z" fill={RED} />
      <path d="M32 34l7-7" fill="none" strokeWidth="2.4" />
      <circle cx="32" cy="34" r="1.6" fill={O} />
    </>
  ),
  'boss-stars': (
    <>
      <path d="M15 44l-2-20 10 8 9-13 9 13 10-8-2 20z" fill={STRAW} />
      <path d="M15 44h34v6H15z" fill={ORANGE} />
      <circle cx="13" cy="23" r="2.6" fill={RED} />
      <circle cx="32" cy="18" r="2.6" fill={RED} />
      <circle cx="51" cy="23" r="2.6" fill={RED} />
      <Glint x={32} y={37} r={4.5} />
    </>
  ),
  'undo-stars': (
    <>
      <Ink d="M20 24h18a9.5 9.5 0 0 1 0 19H25" />
      <Ink d="M27 16.5l-8 7.5 8 7.5" />
      <Star x={36} y={33.5} r={5.5} />
    </>
  ),
  'hat-trick': (
    <>
      <Star x={19} y={20} r={5} />
      <Star x={32} y={14} r={5} />
      <Star x={45} y={20} r={5} />
      <path d="M22 43v-9a10 9 0 0 1 20 0v9z" fill={STRAW} />
      <path d="M22 38h20v5H22z" fill={RED} />
      <ellipse cx="32" cy="44" rx="19" ry="5" fill={STRAW} />
    </>
  ),
  'last-drop': (
    <>
      <g transform="rotate(-125 31 28)">
        <path d="M27 9h8v7h-8z" fill={TIMBER} />
        <path d="M22 20c0-3 4-4 5-4h8c1 0 5 1 5 4v19a3 3 0 0 1-3 3H25a3 3 0 0 1-3-3z" fill={SKY} />
        <path d="M24 27h14v9H24z" fill={CREAM} />
      </g>
      <path d="M19 41c4 5 3.5 9 0 9s-4-4 0-9z" fill={O} />
    </>
  ),
  'all-weather': (
    <>
      <path d="M25 11a10.5 10.5 0 1 0 10.5 14A9 9 0 0 1 25 11z" fill={STRAW} />
      <path d="M22 41a6 6 0 0 1 1.5-11.8 8.5 8.5 0 0 1 16-1.7A7 7 0 0 1 44 41z" fill={CREAM} />
      <path d="M35 39l-6 8h5l-3 7 9-10h-5l3-5z" fill={STRAW} />
    </>
  ),

  // ---------------------------------------------------------------- mischief
  'movie-night': (
    <>
      <circle cx="24" cy="27" r="5.5" fill="#fbe39a" />
      <circle cx="40" cy="27" r="5.5" fill="#fbe39a" />
      <circle cx="32" cy="24" r="6" fill={CREAM} />
      <circle cx="27" cy="19" r="5" fill={CREAM} />
      <circle cx="37" cy="18.5" r="5" fill="#fbe39a" />
      <path d="M19 30h26l-3 21H22z" fill={CREAM} />
      <path d="M24.5 30h5l.5 21h-4zM34.5 30h5l-1.5 21h-4z" fill={RED} />
    </>
  ),
  encore: (
    <>
      <Ink d="M46 13H22" />
      <Ink d="M27 7.5 20.5 13l6.5 5.5" />
      <circle cx="32" cy="50" r="3.2" fill={TIMBER} />
      <path d="M22 42c1-12 2-20 10-20s9 8 10 20l3.5 5h-27z" fill={STRAW} />
      <path d="M23 38.5h18" fill="none" />
    </>
  ),
  cramp: (
    <>
      <Ink d="M13 36c-2-14 16-20 19-8s-17 16-8 20 24-18 14-24-22 22-6 24 20-14 14-18" w={2.6} />
      <Pencil x={46} y={30} turn={-62} long={15} />
    </>
  ),
  balloon: (
    <>
      <path d="M12 13h40" fill="none" strokeDasharray="3 4" />
      <Ink d="M24 30c0-11 16-11 16 0s-16 11-16 0z" fill={VIOLET} edge="#3b1f66" />
      <path d="M32 39.5c-2 3 2 5 0 8" fill="none" />
      <path d="M16 30l3-3.5 3 3.5M42 30l3-3.5 3 3.5M29 19l3-3.5 3 3.5" fill="none" />
    </>
  ),
  'kitchen-sink': (
    <>
      <Ink d="M32 33V21a6 6 0 0 1 12 0v2" fill={STEEL} />
      <circle cx="21" cy="29" r="3" fill={CREAM} />
      <Ink d="M17 22l6-3" w={2.4} />
      <path d="M11 33h42l-5 16H16z" fill={CREAM} />
      <path d="M15 38h34" fill="none" />
      <path d="M44 27c2 3 2 5 0 5s-2-2 0-5z" fill={BLUE} />
    </>
  ),
  'art-thief': (
    <>
      <path d="M15 22l9 2-3 6z" fill={SLATE} />
      <ellipse cx="30" cy="26" rx="11" ry="8" fill={SLATE} />
      <path d="M24 22c4-10 12-10 14-4-4 0-8 2-10 6z" fill={SLATE} />
      <circle cx="42" cy="20" r="6" fill={SLATE} />
      <path d="M47 18l7 2.5-7 2.5z" fill={STRAW} />
      <circle cx="43.5" cy="19" r="1.3" fill={CREAM} stroke="none" />
      <path d="M27 33v8M34 33v8" fill="none" />
      <Ink d="M16 46c5-7 9 2 14-3s8 1 14-3" />
    </>
  ),
  goat: (
    <>
      <path d="M26 24c-3-9-10-10-13-4 4-2 7 1 8 6zM38 24c3-9 10-10 13-4-4-2-7 1-8 6z" fill={WOOD} />
      <path d="M22 28l-8 1 7 5zM42 28l8 1-7 5z" fill={CREAM} />
      <path d="M22 26c4-5 16-5 20 0l-2 14c-1 7-15 7-16 0z" fill={CREAM} />
      <path d="M29 46l3 7 3-7z" fill={CREAM} />
      <circle cx="27" cy="31" r="1.5" fill={O} stroke="none" />
      <circle cx="37" cy="31" r="1.5" fill={O} stroke="none" />
      <path d="M29 40h6l-3 3z" fill={PINK} />
    </>
  ),

  // ---------------------------------------------------------- the fairground
  clubhouse: (
    <>
      <ellipse cx="32" cy="45" rx="21" ry="7" fill={GRASS} />
      <ellipse cx="29" cy="44.5" rx="5.5" ry="2" fill={O} />
      <path d="M29 44.5V13" fill="none" strokeWidth="2.2" />
      <path d="M29 13l15 5.5L29 24z" fill={STRAW} />
      <circle cx="43" cy="43" r="3.2" fill={CREAM} />
    </>
  ),
  'under-par': (
    <>
      <path d="M22 39h8l-2.5 12h-3z" fill={STRAW} />
      <circle cx="26" cy="28" r="11" fill={CREAM} />
      <path d="M22 25a1 1 0 0 0 2 0M28 23a1 1 0 0 0 2 0M25 31a1 1 0 0 0 2 0M31 29a1 1 0 0 0 2 0" fill="none" strokeWidth="1.2" />
      <Ink d="M46 16v20" />
      <Ink d="M40 31l6 7 6-7" />
    </>
  ),
  unscathed: (
    <>
      <path d={heart(22, 25, 1.05)} fill={CREAM} />
      <path d={heart(42, 25, 1.05)} fill={CREAM} />
      <path d={heart(32, 41, 1.05)} fill={CREAM} />
    </>
  ),
  gold: (
    <>
      <path d="M23 9h9l4 15h-9z" fill={BLUE} />
      <path d="M41 9h-9l-4 15h9z" fill={CREAM} />
      <circle cx="32" cy="38" r="13" fill={STRAW} />
      <circle cx="32" cy="38" r="8.5" fill="none" stroke="#a87c16" />
      <path d="M29.5 35.5 33 33v10" fill="none" strokeWidth="2.4" />
    </>
  ),
  clouds: (
    <>
      <Hen x={31} y={25} s={1.15} />
      <path d="M12 50a6 6 0 0 1 2-11 7 7 0 0 1 12-2 7.5 7.5 0 0 1 13 1 6.5 6.5 0 0 1 11 3 5 5 0 0 1 1 9z" fill={CREAM} />
    </>
  ),
  company: (
    <>
      <Pencil x={15} y={47} turn={-45} body="#80ca62" long={34} />
      <Pencil x={49} y={47} turn={-135} body={PINK} long={34} />
    </>
  ),
  'grand-tour': (
    <>
      <path d="M11 20c12 9 30 9 42 0" fill="none" />
      <path d="M13 22l7 3.5L14 34z" fill={STRAW} />
      <path d="M22 26.5l7 1.5-4.5 9z" fill={CREAM} />
      <path d="M35 28l7-1.5-2.5 10.5z" fill={BLUE} />
      <path d="M44 25.5l7-3.5-1 12z" fill={STRAW} />
      <Star x={32} y={45} r={6} fill={CREAM} />
    </>
  ),

  // ----------------------------------------------------------- the long haul
  roost: (
    <>
      <path d="M17 48V30l15-13 15 13v18z" fill={RED} />
      <path d="M14 32l18-16 18 16" fill="none" stroke={O} strokeWidth="5.5" />
      <path d="M14 32l18-16 18 16" fill="none" stroke={CREAM} strokeWidth="2.6" />
      <circle cx="32" cy="29" r="3.5" fill={CREAM} />
      <path d="M27 36h10v12H27z" fill="#5a3421" />
      <path d="M27 36l10 12M37 36L27 48" fill="none" stroke={CREAM} strokeWidth="1.2" />
      <path d="M10 48h44" fill="none" />
    </>
  ),
  week: (
    <>
      <path d="M15 17h34v32H15z" fill={CREAM} />
      <path d="M15 17h34v9H15z" fill={RED} />
      <path d="M23 13v8M41 13v8" fill="none" strokeWidth="2.6" />
      <path d="M26 31h12l-7 13" fill="none" strokeWidth="3.2" />
    </>
  ),
  rows: (
    <>
      <path d="M30.5 14h3.5v38h-3.5z" fill={TIMBER} />
      <path d="M22 15h20l5 4.5-5 4.5H22z" fill={WOOD} />
      <path d="M43 27H23l-5 4.5 5 4.5h20z" fill={CREAM} />
      <path d="M24 39h17l5 4.5-5 4.5H24z" fill={WOOD} />
    </>
  ),
  sweep: (
    <>
      <path d="M14 14l23 23" fill="none" stroke={O} strokeWidth="5.5" />
      <path d="M14 14l23 23" fill="none" stroke={WOOD} strokeWidth="2.8" />
      <path d="M33 41l8-8 13 9-12 12z" fill={STRAW} />
      <path d="M37 45l9 7M41 41l9 7" fill="none" strokeWidth="1.2" />
      <path d="M31 39l8-8 3 3-8 8z" fill={RED} />
      <Glint x={46} y={18} r={5.5} />
      <Glint x={20} y={42} r={4} />
    </>
  ),
  'rabbit-hole': (
    <>
      <path d="M40 12c-2 3-1 5 1 7M45 12c0 3-1 5-2 7M49 15c-2 2-4 3-6 4" fill="none" stroke={GRASS} strokeWidth="2.2" />
      <path d="M38 19c3-2 8 0 8 3l-8 13c-3-4-3-12 0-16z" fill={ORANGE} />
      <path d="M9 49c6-18 40-18 46 0z" fill="#a8743f" />
      <ellipse cx="29" cy="43" rx="9" ry="5.5" fill={O} />
    </>
  ),
  splash: (
    <>
      <circle cx="32" cy="27" r="8" fill={SLATE} />
      <path d="M28.5 24.5a4 4 0 0 1 3-2.5" fill="none" stroke={CREAM} />
      <path d="M17 40c-3-5-3-9 0-12 1 5 3 7 5 10zM47 40c3-5 3-9 0-12-1 5-3 7-5 10z" fill={SKY} />
      <path d="M9 42q5.5-6 11 0t11 0 11 0 11 0v9H9z" fill={BLUE} />
    </>
  ),
  'ink-mile': (
    <>
      <Ink d="M9 49c8-5 12 3 20-1s14 4 26-2" />
      <path d="M21 46V27a11 11 0 0 1 22 0v19z" fill="#e6dfcf" />
      <text x="32" y="30" fontSize="9.5" fontWeight="700" textAnchor="middle" fill={O} stroke="none">
        1
      </text>
      <text x="32" y="40" fontSize="8.5" fontWeight="700" textAnchor="middle" fill={O} stroke="none">
        km
      </text>
    </>
  ),
};

interface Props {
  id: string;
  /** Earned: in full colour. Otherwise a grey outline, and for a secret one only a question mark. */
  on: boolean;
  size?: number;
  className?: string;
}

/** One sticker as a picture. It says nothing by itself: whatever shows it puts its name next to it. */
export default function StickerArt({ id, on, size = 64, className = '' }: Props) {
  const sticker = stickerOf(id);
  if (!sticker) return null;
  const { d, field } = BACKINGS[sticker.page];
  const dark = !on && sticker.secret;
  return (
    <svg className={`sticker-art${on ? '' : ' sticker-art-off'} ${className}`.trimEnd()} width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {on && <path className="sticker-shade" d={d} transform="translate(1.5 2.5)" />}
      <path className="sticker-back" d={d} />
      {on && <path d={d} fill={field} transform="translate(32 32) scale(0.86) translate(-32 -32)" />}
      {dark ? (
        <text className="sticker-dark" x="32" y="42" fontSize="28" fontWeight="700" textAnchor="middle">
          ?
        </text>
      ) : (
        <g className="sticker-motif" stroke={O} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
          {MOTIFS[id]}
        </g>
      )}
    </svg>
  );
}
