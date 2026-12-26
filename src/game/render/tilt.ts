import type { Game } from '../engine';
import { DEG } from '../geometry';
import { COLORS, SH, TAU, type View } from './theme';

/**
 * A cowbell on a string, on levels where the board can be tipped. It hangs the way everything falls, so it shows which way is down.
 * It never swings: it is there to be read. Behind it, a mark for level, and one at either end of how far it goes.
 */
type Ctx = CanvasRenderingContext2D;

/** Where it is nailed up, from the left and below the top of what is on screen, and how long the string is (m). */
const AT = 1.35;
const BELOW = 0.32;
const STRING = 0.95;

const B = { string: '#7a5a3a', brass: '#d9a441', dark: '#8a5a1c', light: '#f6d98a', mark: 'rgba(43, 26, 18, 0.45)' };

export function paintBell(ctx: Ctx, { tilt }: Game, view: View): void {
  if (!tilt) return;
  ctx.save();
  ctx.translate(AT, view.top - BELOW);

  ctx.lineCap = 'round';
  ctx.strokeStyle = B.mark;
  ctx.lineWidth = 0.05;
  for (const angle of [-tilt.most, 0, tilt.most]) {
    const [s, c] = [Math.sin(angle * DEG), -Math.cos(angle * DEG)];
    ctx.beginPath();
    ctx.moveTo(s * (STRING + 0.72), c * (STRING + 0.72));
    ctx.lineTo(s * (STRING + 0.86), c * (STRING + 0.86));
    ctx.stroke();
  }

  ctx.rotate(tilt.angle * DEG);
  ctx.strokeStyle = B.string;
  ctx.lineWidth = 0.055;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -STRING);
  ctx.stroke();

  const bell = () => {
    ctx.beginPath();
    ctx.moveTo(-0.15, -STRING);
    ctx.lineTo(0.15, -STRING);
    ctx.lineTo(0.29, -STRING - 0.46);
    ctx.lineTo(-0.29, -STRING - 0.46);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(SH[0], SH[1]);
  bell();
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  ctx.restore();
  // The clapper, and the bell over it.
  ctx.beginPath();
  ctx.arc(0, -STRING - 0.5, 0.09, 0, TAU);
  ctx.fillStyle = B.dark;
  ctx.fill();
  bell();
  ctx.fillStyle = B.brass;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = B.dark;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.strokeStyle = B.light;
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.09, -STRING - 0.1);
  ctx.lineTo(-0.16, -STRING - 0.36);
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(AT, view.top - BELOW, 0.07, 0, TAU);
  ctx.fillStyle = B.dark;
  ctx.fill();
}

/** How far the picture of the board turns along at the most, in degrees. Any more, and its corners would go off a phone. */
const LEAN = 2.5;
/** And how fast (degrees a second). */
const LEANS = 9;

/** The next angle for the picture to be at, so that the board is seen to tip and not just what is on it. `calm` keeps it straight. */
export function leanOf({ tilt, status, level }: Game, was: number, calm: boolean, dt: number): number {
  if (!tilt) return 0;
  // What is on a tall board goes by behind the edge of the screen, and a sheet is easier to read when it is straight.
  const to = calm || status === 'won' || status === 'lost' || level.tall ? 0 : (tilt.angle / tilt.most) * LEAN;
  return Math.abs(to - was) <= LEANS * dt ? to : was + Math.sign(to - was) * LEANS * dt;
}

/**
 * Where on the board a pointer is, from 0 to 1 across it and down it. `box` is what the browser says is its place on screen, which
 * for a board that leans is the upright box around it. That box and the board have the same middle.
 */
export function pointOn(box: { left: number; top: number; width: number; height: number }, x: number, y: number, lean = 0): [number, number] {
  if (!lean) return [(x - box.left) / box.width, (y - box.top) / box.height];
  const [s, c] = [Math.sin(lean * DEG), Math.cos(lean * DEG)];
  const wide = Math.abs(s);
  const w = (box.width * c - box.height * wide) / (c * c - s * s);
  const h = (box.height * c - box.width * wide) / (c * c - s * s);
  const [dx, dy] = [x - box.left - box.width / 2, y - box.top - box.height / 2];
  return [(dx * c + dy * s) / w + 0.5, (dy * c - dx * s) / h + 0.5];
}
