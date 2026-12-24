/**
 * How much of a fuss to make of a win, and the paper confetti that goes with it. All of it is only for show: it
 * runs beside the game and never touches it.
 */

/** Everything there is to see is over and gone by then, in ms after the win. */
export const CHEER_MS = 2500;

export type Cheer = 'burst' | 'puff' | null;

/**
 * Three stars for the first time, or a better three-star run than ever, get the lot. Lesser wins that got the player
 * further, and three stars over again, get a puff. Anything else has been cheered before.
 */
export function cheerFor(stars: number, starsBefore: number | undefined, newBest: boolean, newFeather: boolean): Cheer {
  const further = newBest || stars > (starsBefore ?? 0);
  if (stars === 3) return further ? 'burst' : 'puff';
  return further || newFeather ? 'puff' : null;
}

const KINDS = ['feather', 'kernel', 'straw', 'star'] as const;

/** A piece of confetti, thrown at time 0. In metres, like the board. */
export interface Scrap {
  kind: (typeof KINDS)[number];
  /** Which of the kind's colours it is cut from. */
  tint: number;
  size: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Its angle, how fast it turns, and where it is in its flutter. */
  angle: number;
  spin: number;
  phase: number;
}

export interface ScrapPose {
  x: number;
  y: number;
  angle: number;
  /** -1..1: how much of its face shows as it tumbles. */
  face: number;
  alpha: number;
}

/** Paper is thrown hard, is soon stopped by the air, and then sinks. */
const DRAG = 3.2;
const FALL = 3.4;
const FADE_S = 0.5;

/** Most of it flies behind the result card. Only a little passes in front, so that the card can be read all along. */
const COUNT = { burst: { behind: 56, front: 22 }, puff: { behind: 10, front: 6 } };

/** A handful from each bottom corner of the board, aimed up and inwards. */
export function throwConfetti(cheer: 'burst' | 'puff', layer: 'behind' | 'front', width: number, random: () => number = Math.random): Scrap[] {
  return Array.from({ length: COUNT[cheer][layer] }, (_, i) => {
    const left = i % 2 === 0;
    const up = (68 + 20 * random() - (cheer === 'puff' ? 6 : 14) * random()) * (Math.PI / 180);
    const speed = cheer === 'burst' ? 20 + 26 * random() : 14 + 14 * random();
    return {
      kind: KINDS[(i >> 1) % KINDS.length],
      tint: Math.floor(random() * 3),
      size: 0.2 + 0.12 * random(),
      x: left ? 0.2 : width - 0.2,
      y: 0.2,
      vx: Math.cos(up) * speed * (left ? 1 : -1),
      vy: Math.sin(up) * speed,
      angle: random() * Math.PI * 2,
      spin: (random() - 0.5) * 9,
      phase: random() * Math.PI * 2,
    };
  });
}

/** Where a scrap is `t` seconds after it was thrown. It only depends on the time, so late frames do no harm. */
export function scrapAt(s: Scrap, t: number): ScrapPose {
  const thrown = (1 - Math.exp(-DRAG * t)) / DRAG;
  // The sway sets in as the throw wears off.
  const loose = 1 - Math.exp(-DRAG * t);
  return {
    x: s.x + s.vx * thrown + 0.3 * loose * Math.sin(s.phase + 3.4 * t),
    y: s.y + (s.vy + FALL) * thrown - FALL * t,
    angle: s.angle + s.spin * thrown * 2 + 0.5 * Math.sin(s.phase + 3.4 * t),
    face: Math.cos(s.phase + 7 * t),
    alpha: Math.max(0, Math.min(1, (CHEER_MS / 1000 - t) / FADE_S)),
  };
}
