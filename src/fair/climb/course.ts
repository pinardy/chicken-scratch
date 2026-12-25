import { BOARD_W, type PieceDef, type Vec } from '../../game/types';

/**
 * What there is on the way up, made stretch by stretch out of a seed. The same seed always gives the same climb.
 *
 * Every stretch is built around a route, a way up that is known to be free. The route decides where things may
 * stand, not the other way round, so a climb can always go on, however high it gets.
 */

/** Her radius, as in the levels. */
export const HEN_R = 0.45;
/** Two stops of the route are at most this far apart, up and across. One hop gets her that far. */
export const ROW = 2.2;
export const ASIDE = 2;
/** The crates here give way to a hop from up to 2.7 m below. */
const CRATE = 2.6;
/** How tough the climb is goes from 0 to 1 over this many metres. */
const FULL = 260;

export type Kind = 'open' | 'ledge' | 'spring' | 'crates' | 'narrow' | 'fan' | 'fox';

/** What there is, from which height on. Each comes up as soon as it can, one new thing at a time. */
export const FROM: Record<Kind, number> = { open: 0, ledge: 10, spring: 18, crates: 28, narrow: 42, fan: 56, fox: 74 };
/** Up to here there is a way round a row of crates. */
export const ROUND = 60;
/** From here on a stretch can have a fan as well as something else. */
export const BOTH = 120;

export interface Stretch {
  kind: Kind;
  from: number;
  to: number;
  pieces: PieceDef[];
  /** Where to go, stop by stop. It carries on from the last stop of the stretch before. */
  route: Vec[];
}

/** 0 at the bottom, 1 as tough as it gets. */
export const toughness = (y: number): number => Math.min(1, Math.max(0, y / FULL));

/** How wide the way through is at this height. */
export const room = (y: number): number => 4.4 - 2 * toughness(y);

function dice(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const keepIn = (x: number, margin: number) => Math.min(BOARD_W - margin, Math.max(margin, x));

export class Course {
  /** Everything below this has been made. */
  top = 0;
  private readonly rnd: () => number;
  /** Where the route has got to. */
  private x = BOARD_W / 2;
  private last: Kind = 'open';
  private readonly met = new Set<Kind>(['open']);
  private made = 0;
  private named = 0;

  constructor(readonly seed: number) {
    this.rnd = dice(seed);
  }

  private between(lo: number, hi: number): number {
    return lo + (hi - lo) * this.rnd();
  }

  private kind(): Kind {
    const { top, last } = this;
    // A trampoline needs a clear sky above it, and the start is for finding out how it works.
    if (last === 'spring' || top < FROM.ledge) return 'open';
    const there = (Object.keys(FROM) as Kind[]).filter((k) => FROM[k] <= top);
    const fresh = there.find((k) => !this.met.has(k));
    if (fresh) return fresh;
    // Open stretches get rarer on the way up.
    if (last !== 'open' && this.rnd() < 0.3 * (1 - toughness(top))) return 'open';
    const other = there.filter((k) => k !== 'open' && k !== last);
    return other.length ? other[Math.floor(this.rnd() * other.length)] : 'open';
  }

  next(): Stretch {
    const kind = this.kind();
    const from = this.top;
    const hard = toughness(from);
    const height = { open: 6, ledge: 6.5, spring: 8, crates: 7.5, narrow: 9, fan: 7, fox: 7.5 }[kind];
    const pieces: PieceDef[] = [];
    const add = (what: string, p: Omit<PieceDef, 'id'>) => pieces.push({ id: `${what}:${++this.named}`, ...p });
    const gap = room(from);
    /** Where the way through is, and from where to where it has to be kept to. */
    const x = keepIn(this.x + this.between(-1, 1) * (kind === 'open' ? 1.6 : kind === 'spring' ? 1 : 3), kind === 'narrow' ? gap / 2 + 0.6 : 1.4);
    const start = from + 3.6;
    let end = start + 1;
    /** The side with more room beside the way through: 1 for the right. */
    const side = x < BOARD_W / 2 ? 1 : -1;
    const beam = (left: number, right: number, y: number) => {
      if (right - left > 0.3) add('ledge', { shape: { kind: 'box', w: right - left, h: 0.34 }, x: (left + right) / 2, y, fixed: true, skin: 'timber' });
    };

    if (kind === 'ledge') {
      const inner = x + (side * gap) / 2;
      const w = Math.min(this.between(2, 3.4), side > 0 ? BOARD_W - inner : inner);
      beam(side > 0 ? inner : inner - w, side > 0 ? inner + w : inner, start + 0.5);
    }
    if (kind === 'fox') {
      const inner = x + (side * gap) / 2;
      const w = Math.min(4, side > 0 ? BOARD_W - inner : inner);
      const [left, right] = side > 0 ? [inner, inner + w] : [inner - w, inner];
      beam(left, right, start);
      const long = 1.25;
      const y = start + 0.17 + 0.33 * long;
      // On a short ledge he can only stand there.
      if (w > long + 0.6) add('fox', { shape: { kind: 'fox', w: long }, x: left + long / 2 + 0.05, y, patrol: { to: right - long / 2 - 0.05, speed: 1 + hard } });
      else add('fox', { shape: { kind: 'fox', w: long }, x: (left + right) / 2, y, fixed: true, faces: side > 0 ? 'left' : 'right' });
    }
    if (kind === 'narrow') {
      const bales = 2 + Math.round(this.rnd() + hard);
      end = start + bales * 1.1;
      for (const [left, right] of [[0, x - gap / 2], [x + gap / 2, BOARD_W]]) {
        if (right - left < 0.5) continue;
        for (let i = 0; i < bales; i++) add('hay', { shape: { kind: 'box', w: right - left, h: 1.1 }, x: (left + right) / 2, y: start + (i + 0.5) * 1.1, fixed: true, skin: 'hay' });
      }
    }
    if (kind === 'crates') {
      const y = start + 0.6;
      add('crate', { shape: { kind: 'box', w: 1.9, h: 0.7 }, x, y, fixed: true, breaks: CRATE });
      // Straight through is the short way. The way round goes once it has been seen a few times: a first row that
      // is shut from wall to wall is where most new players would end.
      const wing = from > ROUND ? BOARD_W : 0.5;
      beam(Math.max(0, x - 0.95 - wing), x - 0.95, y);
      beam(x + 0.95, Math.min(BOARD_W, x + 0.95 + wing), y);
    }
    if (kind === 'spring') {
      const at = keepIn((side > 0 ? Math.max(x, this.x) : Math.min(x, this.x)) + side * this.between(1.9, 2.7), 0.95);
      add('spring', { shape: { kind: 'box', w: 1.8, h: 0.4 }, x: at, y: from + 2.2, fixed: true, spring: 7 });
      for (const up of [2.6, 4.2, 5.8]) add('corn', { shape: { kind: 'star', r: 0.42 }, x: at, y: from + 2.2 + up });
    }
    if (kind === 'fan' || (from > BOTH && kind !== 'spring' && kind !== 'open' && this.rnd() < 0.45 * hard)) {
      const left = this.rnd() < 0.5;
      const y = from + (kind === 'fan' ? 3 : 1.7);
      add('fan', { shape: { kind: 'box', w: 0.8, h: 1.3 }, x: left ? 0.4 : BOARD_W - 0.4, y, angle: left ? 0 : 180, fixed: true, wind: { reach: 7.5, push: 2.2 + 2.6 * hard } });
    }

    const route: Vec[] = [];
    // Across first, then straight up through whatever it is.
    const stops = Math.ceil((start - 0.9 - from) / ROW);
    for (let i = 1; i <= stops; i++) route.push([this.x + ((x - this.x) * i) / stops, from + ((start - 0.9 - from) * i) / stops]);
    const rest = Math.ceil((from + height - route[route.length - 1][1]) / ROW);
    for (let i = 1, y = route[route.length - 1][1]; i <= rest; i++) route.push([x, y + ((from + height - y) * i) / rest]);

    // Something to go for. Off to one side now and then, for the bold.
    if (kind !== 'spring' && (this.made < 1 || this.rnd() < 0.8)) {
      const at = route[kind !== 'open' ? stops - 1 : this.made ? 1 : route.length - 1];
      const off = kind === 'open' ? this.between(-1.8, 1.8) : 0;
      add('corn', { shape: { kind: 'star', r: 0.42 }, x: keepIn(at[0] + off, 0.8), y: at[1] });
    }
    if (kind !== 'spring' && kind !== 'open' && this.rnd() < 0.5) add('corn', { shape: { kind: 'star', r: 0.42 }, x, y: Math.min(end + 0.9, from + height - 0.4) });

    this.met.add(kind);
    this.last = kind;
    this.x = x;
    this.top = from + height;
    this.made++;
    return { kind, from, to: this.top, pieces, route };
  }
}
