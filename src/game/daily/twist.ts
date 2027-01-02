import { INK_CHOICES } from '../inks';
import { BOARD_W, type Cond, type InkChoice, type LevelDef, type PieceDef, type Rect, type Vec } from '../types';

/*
 * What makes a level that everyone knows a new puzzle for a day. Each twist turns a level into another plain level,
 * so the engine, the hints and undo need to know nothing about it.
 */

export interface Twist {
  /** Left and right change places. */
  mirror?: true;
  /** Everything is drawn in this ink, whatever the level offers. */
  ink?: InkChoice;
  /** This many metres of ink for the whole attempt. */
  inkLimit?: number;
  /** Every shape is a dot. */
  dots?: true;
  /** Another area behind chicken wire. */
  wire?: Rect;
  /** The hen is an egg today. */
  egg?: true;
}

/** As in the Eggs chapter: a drop of 1.25 metres. */
const FRAGILE = 5;

/** The level with the twist put on it. Its own challenge, opening line and first guide were made for the plain one, so they go. */
export function twisted(base: LevelDef, twist: Twist): LevelDef {
  const { bonus: _bonus, intro: _intro, guide: _guide, pinGuide: _pinGuide, ...plain } = base;
  let level: LevelDef = plain;
  if (twist.egg) level = hatchedBack(level);
  if (twist.wire) level = { ...level, goal: wired(level.goal), noDraw: [...(level.noDraw ?? []), twist.wire] };
  if (twist.ink) level = { ...level, inks: undefined, ink: twist.ink === 'normal' ? undefined : twist.ink };
  if (twist.inkLimit !== undefined) level = { ...level, inkLimit: twist.inkLimit };
  if (twist.dots) level = { ...level, dots: true };
  // Last, so that a wire is given as it lies on the plain level.
  return twist.mirror ? mirrored(level) : level;
}

const WIRE = 'No drawing behind the chicken wire.';
const wired = (goal: string) => (goal.includes(WIRE) ? goal : `${goal} ${WIRE}`);

// ------------------------------------------------------------------ mirror

const flip = ([x, y]: Vec): Vec => [BOARD_W - x, y];
const flipRect = (r: Rect): Rect => ({ ...r, x: BOARD_W - r.x - r.w });
/** Only walls are ever called left or right. */
const flipWords = (text: string) => text.replace(/\b(left|right)(?= wall)/g, (side) => (side === 'left' ? 'right' : 'left'));

export function mirrored(level: LevelDef): LevelDef {
  return {
    ...level,
    goal: flipWords(level.goal),
    hint: flipWords(level.hint),
    ...(level.lost && { lost: flipWords(level.lost) }),
    pieces: level.pieces.map(flipPiece),
    // A zone on a piece is given in that piece's own frame. Zones are placed by their middle.
    ...(level.zones && { zones: level.zones.map((z) => ({ ...z, x: z.on ? -z.x : BOARD_W - z.x })) }),
    ...(level.noDraw && { noDraw: level.noDraw.map(flipRect) }),
    ...(level.water && { water: level.water.map(flipRect) }),
    ...(level.mud && { mud: level.mud.map(flipRect) }),
    ...(level.upside && { upside: level.upside.map(flipRect) }),
    ...(level.sketch && { sketch: level.sketch.map((s) => ({ ...s, points: s.points.map(flip) })) }),
    ...(level.placing && { placing: { ...level.placing, ...flipRect(level.placing), ...(level.placing.star && { star: flip(level.placing.star) }) } }),
    win: level.win.map(flipCond),
    ...(level.lose && { lose: level.lose.map(flipCond) }),
  };
}

/** The nozzle goes to the other end. */
const flipBellows = ({ left, ...rest }: NonNullable<PieceDef['bellows']>): NonNullable<PieceDef['bellows']> => (left ? rest : { ...rest, left: true });

function flipPiece(def: PieceDef): PieceDef {
  const { shape, angle = 0 } = def;
  return {
    ...def,
    x: BOARD_W - def.x,
    // A fan and a cannon point out of their right-hand face and scissors open to the right, so they have to turn round. For all others, up stays up.
    angle: def.wind || def.snips || def.cannon ? 180 - angle : -angle,
    ...(shape.kind === 'poly' && { shape: { ...shape, points: shape.points.map(([x, y]): Vec => [-x, y]).reverse() } }),
    ...(def.pivot && { pivot: flip(def.pivot) }),
    ...(def.gate && { gate: { to: flip(def.gate.to) } }),
    ...(def.cable && { cable: { to: flip(def.cable.to) } }),
    ...(def.whirl && { whirl: { ...def.whirl, to: BOARD_W - def.whirl.to } }),
    ...(def.patrol && { patrol: { ...def.patrol, to: BOARD_W - def.patrol.to } }),
    ...((shape.kind === 'fox' || shape.kind === 'goat' || shape.kind === 'pig' || shape.kind === 'dog' || shape.kind === 'sheep' || def.pours || def.key) && { faces: def.faces === 'left' ? 'right' : 'left' }),
    ...(def.drops && { drops: flip(def.drops) }),
    ...(def.belt && { belt: -def.belt }),
    ...(def.turn && { turn: -def.turn }),
    ...(def.hub && { hub: { ...def.hub, turn: -def.hub.turn } }),
    ...(def.drives && { drives: -def.drives }),
    ...(def.walks && { walks: -def.walks }),
    ...(def.bellows && { bellows: flipBellows(def.bellows) }),
    ...(def.ratchet && { ratchet: def.ratchet === 'left' ? 'right' : 'left' }),
  };
}

function flipCond(cond: Cond): Cond {
  if (cond.type === 'not') return { ...cond, cond: flipCond(cond.cond) };
  if (cond.type !== 'touch') return cond;
  return cond.b === 'leftWall' ? { ...cond, b: 'rightWall' } : cond.b === 'rightWall' ? { ...cond, b: 'leftWall' } : cond;
}

/** A solution for the mirrored level, as far as physics is symmetrical. */
export const flipShape = <T extends { points: Vec[]; pins?: Vec[] }>(s: T): T => ({ ...s, points: s.points.map(flip), ...(s.pins && { pins: s.pins.map(flip) }) });

// --------------------------------------------------------------------- egg

const isHen = (p: PieceDef) => p.shape.kind === 'ball' && !p.metal && !p.planet && !p.key && !p.firefly && !p.inkDrop && p.fragile === undefined && (p.skin === undefined || p.skin === 'hen');
const EGG_WORDS: Array<[RegExp, string]> = [
  [/\bhen\b/g, 'egg'],
  [/\bher(?= (own )?perch)/g, 'its'],
  [/\b(her|she)\b/g, 'it'],
  [/\bShe\b/g, 'It'],
];
const eggWords = (text: string) => EGG_WORDS.reduce((t, [from, to]) => t.replace(from, to), text);

function hatchedBack(level: LevelDef): LevelDef {
  return {
    ...level,
    goal: eggWords(level.goal),
    ...(level.lost && { lost: eggWords(level.lost) }),
    pieces: level.pieces.map((p) => (isHen(p) ? { ...p, skin: 'egg', fragile: FRAGILE } : p)),
  };
}

// ------------------------------------------------------------------- words

const metres = (m: number) => `${m} ${m === 1 ? 'metre' : 'metres'} of ink`;

/** The twist in a few words, for the sign on the barn. */
export function nameOf(t: Twist): string {
  const parts = [
    t.dots && 'Dots only',
    t.ink && `${INK_CHOICES[t.ink].label} only`,
    t.inkLimit !== undefined && `Just ${metres(t.inkLimit)}`,
    t.egg && 'The hen is an egg',
    t.wire && 'More chicken wire',
    t.mirror && 'Mirror image',
  ].filter((p) => typeof p === 'string');
  return parts.map((p, i) => (i ? p[0].toLowerCase() + p.slice(1) : p)).join(', ');
}

const INK_NOTES: Record<InkChoice, string> = {
  normal: 'Nothing but plain ink.',
  bouncy: 'Bouncy ink only: things spring off it.',
  ice: 'Ice ink only: it has next to no grip.',
  balloon: 'Balloon ink only: all you draw floats up.',
  rope: 'Rope ink only: it is floppy, and its ends tie on.',
  honey: 'Honey ink only: it sticks to what it touches.',
  vanish: 'Vanishing ink only: what you draw is soon gone again.',
  copper: 'Copper ink only: heavy as ever, and it carries electricity.',
  elastic: 'Elastic ink only: it stretches, and snaps back.',
  glider: 'Glider ink only: it sails sideways as it falls.',
  echo: 'Echo ink only: whatever you draw comes a second time.',
  magnet: 'Magnet ink only: what you draw pulls iron towards it.',
  sprout: 'Growing ink only: a line keeps growing the way you drew it.',
  portal: 'Portal ink only: what goes into one line comes out of the next.',
  clay: 'Clay ink only: it sags while it is soft, then dries hard.',
  motor: 'Motor ink only: what you draw turns, the way you draw it.',
};

/** What to look out for, on the board before the first shape. */
export function noteOf(t: Twist): string {
  const parts = [
    t.dots && 'Only dots: wherever you press, you get a dot.',
    t.ink && INK_NOTES[t.ink],
    t.inkLimit !== undefined && `You have just ${metres(t.inkLimit)}.`,
    t.egg && 'The hen has turned back into an egg. Go easy, or it breaks.',
    t.wire && 'There is more chicken wire than usual.',
    t.mirror && 'Left and right have changed places.',
  ].filter((p) => typeof p === 'string');
  return parts.join(' ');
}
