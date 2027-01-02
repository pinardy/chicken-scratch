import { CATALOG, KINDS, kindOf, type Kind } from '../editor/catalog';
import { MOST } from '../editor/limits';
import { addPiece, full, keepOnBoard, moveTo, patch, resize, setPiece, shift } from '../editor/ops';
import { fitScale } from '../editor/scales';
import { boundsOf, localBox, type Box } from '../editor/shapes';
import { levelId } from '../editor/validate';
import { DYES } from '../game/paint';
import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from '../game/types';
import type { FreeGame } from './freeGame';

/** What can be done with the pieces in free play, as steps from one board to the next. The edits are the level editor's. */

/** At most this many pieces that move by themselves. A cheap phone has to keep up with all of them at once. */
export const MOST_LOOSE = 24;
/** How much one press of "turn" and "bigger" does. */
const TURN = 15;
const STEP_UP = 1.25;

const isLoose = (p: PieceDef) => !p.fixed && !p.pivot && p.shape.kind !== 'star' && p.shape.kind !== 'fox' && p.shape.kind !== 'mill' && !p.lift;

/** What there is to play with. There is no end of ink here, so a drop of it would be no use. */
export const TOYS: Kind[] = KINDS.filter((k) => k !== 'inkdrop' && k !== 'rooster' && k !== 'scarecrow' && k !== 'lever' && k !== 'yoked');

/** Why there is no room for another one of these, or null. */
export function noRoomFor(level: LevelDef, kind: Kind): string | null {
  if (level.pieces.length >= MOST.pieces) return 'The yard is full. Take something away first.';
  if (full(level, kind)) return `That’s all the ${CATALOG[kind].plural} there are.`;
  if (level.pieces.filter(isLoose).length >= MOST_LOOSE && isLoose({ id: '', x: 0, y: 0, ...CATALOG[kind].make() })) {
    return 'It’s getting crowded. Take something away first.';
  }
  return null;
}

/** A crow takes things towards the middle, where there is room for them. Zip lines and whirlwinds go there, too. */
export const inwards = (p: PieceDef): PieceDef => {
  const on = (by: number) => (p.x < BOARD_W / 2 ? p.x + by : p.x - by);
  if (p.drops) return patch(p, { drops: [on(2.5), Math.max(1, p.y - 2)] });
  if (p.cable) return patch(p, { cable: { to: [on(4.5), Math.max(1, p.y + 0.5)] } });
  return p.whirl ? patch(p, { whirl: { ...p.whirl, to: on(3) } }) : p;
};

/** A new piece as it comes out of the box. */
function unpack(level: LevelDef, kind: Kind, setup?: LevelDef): { level: LevelDef; id: string } | null {
  if (noRoomFor(level, kind)) return null;
  const made = addPiece(level, kind, setup?.pieces);
  if (!made) return null;
  // A fox that only stands there is no fun, nor is a chick, and hay is there to be burnt.
  const lively = (p: PieceDef): PieceDef => {
    if (p.shape.kind === 'fox') return patch(p, { patrol: { to: p.x < BOARD_W / 2 ? p.x + 4 : p.x - 4 }, faces: undefined });
    return kind === 'chick' ? patch(p, { follows: 1.2 }) : p.skin === 'hay' ? patch(p, { burns: 4 }) : p;
  };
  // Every other patch of mushrooms does the opposite, and every pot has the next colour.
  const last = level.pieces.findLast((p) => p.mushroom)?.mushroom;
  const dye = level.pieces.findLast((p) => p.dye)?.dye;
  const other = (p: PieceDef): PieceDef => (p.mushroom && last ? patch(p, { mushroom: last === 'grow' ? 'shrink' : 'grow' }) : p.dye && dye ? patch(p, { dye: (dye % DYES.length) + 1 }) : p);
  return { level: setPiece(made.level, made.sel, (p) => inwards(other(lively(p)))), id: made.sel };
}

/** Add a piece without saying where: loose things drop in from above, the rest finds a place of its own. */
export function dropIn(game: FreeGame, now: LevelDef, kind: Kind, random: () => number = Math.random): { level: LevelDef; id: string } | null {
  const made = unpack(now, kind, game.setup.level);
  const p = made?.level.pieces.find((q) => q.id === made.id);
  if (!made || !p || !isLoose(p)) return made;
  const b = boundsOf({ ...p, x: 0, y: 0 });
  const y = BOARD_H - 0.2 - b.y1;
  let x = BOARD_W / 2;
  for (let i = 0; i < 12; i++) {
    x = 0.3 - b.x0 + random() * (BOARD_W - 0.6 - (b.x1 - b.x0));
    if (!game.occupied(x + b.x0, y + b.y0, x + b.x1, y + b.y1)) break;
  }
  return { level: moveTo(made.level, made.id, x, y), id: made.id };
}

/** Add a piece right there. `setup` is what "Again" goes back to. */
export function putIn(now: LevelDef, kind: Kind, [x, y]: Vec, setup?: LevelDef): { level: LevelDef; id: string } | null {
  const made = unpack(now, kind, setup);
  return made && { level: setPiece(moveTo(made.level, made.id, x, y), made.id, inwards), id: made.id };
}

const onBoard = (p: PieceDef): PieceDef => {
  const [x, y] = keepOnBoard(p, p.x, p.y);
  return x === p.x && y === p.y ? p : shift(p, x, y);
};

/** Turned by a notch; it stops at every multiple of one. */
export function turned(p: PieceDef, way: 1 | -1): PieceDef {
  // Most animals turn round, and a crow takes things the other way.
  if (['goat', 'pig', 'dog', 'sheep'].includes(p.shape.kind)) return patch(p, { faces: p.faces === 'left' ? undefined : 'left' });
  if (p.drops) return shift({ ...p, drops: [2 * p.x - p.drops[0], p.drops[1]] }, p.x, p.y);
  // So does a zip line, and a whirlwind.
  if (p.cable) return shift({ ...p, cable: { to: [2 * p.x - p.cable.to[0], p.cable.to[1]] } }, p.x, p.y);
  if (p.whirl) return shift({ ...p, whirl: { ...p.whirl, to: 2 * p.x - p.whirl.to } }, p.x, p.y);
  // And so does a hen who walks in her sleep.
  if (p.walks) return patch(p, { walks: -p.walks });
  // To the right is up, as on a piano.
  if (p.bell) return patch(p, { bell: Math.min(8, Math.max(1, p.bell - way)) });
  const next = Math.round((p.angle ?? 0) / TURN + way) * TURN;
  const angle = ((((next + 180) % 360) + 360) % 360) - 180;
  return onBoard(patch(p, { angle: angle === -180 ? 180 : angle || undefined }));
}

/** There is no telling which way up a ball is, or a fox. */
export const canTurn = (p: PieceDef) => Boolean(p.walks) || !['ball', 'star', 'fox', 'mill'].includes(p.shape.kind) && !p.lift && !p.bees && !p.hub && !p.scale;

export function resized(p: PieceDef, way: 1 | -1): PieceDef {
  const b = localBox(p.shape);
  const k = STEP_UP ** way;
  // Bigger scales have longer arms.
  if (p.scale) return fitScale({ ...p, scale: { ...p.scale, arm: Math.round(p.scale.arm * k * 10) / 10 } });
  const w = (b.x1 - b.x0) * k;
  // Flat things get longer, not thicker.
  const h = ['cup', 'cart', 'poly'].includes(p.shape.kind) || (p.shape.kind === 'box' && !p.fixed) || p.wind || p.magnet || p.sling || p.cannon || p.cage || p.whirl || p.silo || p.bellows ? (b.y1 - b.y0) * k : undefined;
  const n = resize(p, { w, h });
  // From the middle, but standing where it stood.
  return onBoard(p.pivot ? n : shift(n, p.x, n.shape.kind === 'ball' || n.shape.kind === 'fox' || ['goat', 'pig', 'dog', 'sheep', 'tractor'].includes(n.shape.kind) || n.bees || n.hub || n.bell || n.pours ? n.y : p.y + (h ? (localBox(n.shape).y1 - b.y1) : 0)));
}

// ------------------------------------------------------------------ surprise

/** How often each kind comes up. Anything that isn't here is as likely as a shelf. */
const LIKELY: Partial<Record<Kind, number>> = { hen: 4, chick: 3, trampoline: 3, shelf: 2, slope: 2, fox: 1, button: 0.5, gate: 0, corn: 1, basket: 1, planet: 0.4, cable: 0.5, gondola: 0.5, airship: 0.4, whirl: 0.4, silo: 0.5, key: 0.5, door: 0, cage: 0, firefly: 0, bloom: 0, walker: 0.5, bellows: 0.5 };
const TILTS = [0, 0, 0, -15, 15];
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** A board that nobody has thought about. */
export function surprise(random: () => number = Math.random): LevelDef {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  let level: LevelDef = blank(Math.floor(random() * 65536));
  if (random() < 0.3) level = { ...level, water: [{ x: 0, y: 0, w: BOARD_W, h: 1.5 + Math.round(random() * 3) / 2 }] };

  const add = (kind: Kind): boolean => {
    const made = unpack(level, kind);
    if (!made) return false;
    const others = level.pieces.map(boundsOf);
    for (let i = 0; i < 20; i++) {
      const at = moveTo(made.level, made.id, random() * BOARD_W, 0.4 + random() * (BOARD_H - 1.4));
      const next = setPiece(at, made.id, (p) => dressUp(p));
      const b = boundsOf(next.pieces.find((p) => p.id === made.id)!);
      if (others.some((o) => overlap(b, o))) continue;
      level = next;
      return true;
    }
    return false;
  };
  const dressUp = (p: PieceDef): PieceDef => {
    if (p.drops || p.cable || p.whirl) return inwards(p);
    if (['goat', 'pig', 'dog', 'sheep'].includes(p.shape.kind)) return patch(p, { faces: pick(['left', undefined]) });
    if (p.wind) return onBoard(patch(p, { angle: pick([90, 90, p.x < BOARD_W / 2 ? undefined : 180]) }));
    if (p.fixed && ['shelf', 'slope', 'trampoline', 'belt'].includes(kindOf(p))) return onBoard(patch(p, { angle: pick(TILTS) || undefined }));
    return p;
  };

  const weights = TOYS.map((k) => LIKELY[k] ?? 1);
  const sum = weights.reduce((a, b) => a + b, 0);
  const any = (): Kind => {
    let r = random() * sum;
    return TOYS.find((_, i) => (r -= weights[i]) < 0) ?? 'hen';
  };
  add('hen');
  add('hen');
  const n = 9 + Math.floor(random() * 6);
  for (let i = 0; i < n; i++) {
    const kind = any();
    // Some things do nothing by themselves.
    if (add(kind) && kind === 'button') add('gate');
    if (kind === 'key') add('door');
    if (kind === 'cable') add('gondola');
    if (kind === 'burrow' || kind === 'lift') add(kind);
  }
  return level;
}

/** An empty yard, in front of one of the farm's many views. */
export function blank(scene: number): LevelDef {
  return { id: levelId(scene), title: '', difficulty: 'easy', goal: '', hint: '', pieces: [], win: [], hold: 1, par: { time: 10, shapes: 1 } };
}
