import { Camera } from '../game/camera';
import { currentOutfit } from '../game/flock';
import { paintStatic } from '../game/render/backdrop';
import { FEATHER_BLUE, FEATHER_SHAPE, STAR_SHAPE } from '../game/render/confetti';
import { paintHen } from '../game/render/hen';
import { LivePainter } from '../game/render/live';
import { COLORS, P, TAU, makeView, toWorldSpace } from '../game/render/theme';
import { pullMark } from '../game/marks';
import { reflect } from '../game/mirror';
import { copiesOf } from '../game/panels';
import { paintCutTrace } from '../game/render/knife';
import { paintPullTrace } from '../game/render/sling';
import { whistleTrace } from '../game/render/whistle';
import { hopTrace } from '../game/render/hop';
import { swapTrace } from '../game/render/swap';
import { frostTrace } from '../game/render/frost';
import { scareTrace } from '../game/render/scarecrow';
import { rewindTrace } from '../game/render/rewind';
import { gustTrace } from '../game/render/gusts';
import { cloneTrace } from '../game/render/clones';
import { flipTrace } from '../game/render/levers';
import { dotOf } from '../game/nibs';
import { penTrace } from '../game/render/pens';
import { DOT_R } from '../game/stroke';
import { BOARD_H } from '../game/types';
import { Attempt } from '../game/undo';
import { ADDRESS, fitTitle, plain, shapesText, timeText, type Win } from './words';

/** The proportions of a phone screen. */
export const PICTURE = { w: 1080, h: 1920 };

const PAPER = { x: 48, y: 128, w: 984, h: 1690 };
const BOARD = { x: 96, y: 372, w: 888 };
/** As far as the hen. */
const TITLE_W = 676;
/** Cut off the top of the board, where the meter for holding the goal is. In metres. */
const CROP = 0.2;
const FONT = '"Fredoka Variable", "Arial Rounded MT Bold", system-ui, sans-serif';
const SOFT = '#6e5648';

const font = (weight: number, size: number) => `${weight} ${size}px ${FONT}`;

/** Canvas text doesn't wait for fonts, so they have to be there first. Names in other scripts are in files of their own. */
async function fontsFor(text: string): Promise<void> {
  try {
    await Promise.all([600, 700].map((weight) => document.fonts.load(font(weight, 40), text)));
  } catch {
    /* it will be the next best font */
  }
}

/** Some browsers scramble whatever is read back from a canvas, against fingerprinting. */
function scrambles(): boolean {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c86432';
  ctx.fillRect(0, 0, 8, 8);
  const { data } = ctx.getImageData(0, 0, 8, 8);
  // A little noise doesn't show.
  return data.some((v, i) => Math.abs(v - [200, 100, 50, 255][i % 4]) > 12);
}

/** Paint a win as a PNG. Null if this browser won't hand pictures over. Without the drawing, it is how the level begins. */
export async function makePicture(game: Attempt, win: Win, hideDrawing: boolean): Promise<Blob | null> {
  await fontsFor(`Level 0123456789 ${plain(win.title)} ${ADDRESS}`);
  if (scrambles()) return null;
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE.w;
  canvas.height = PICTURE.h;
  // No guide either: that is a drawing as well.
  paintPicture(canvas.getContext('2d', { alpha: false })!, hideDrawing ? new Attempt({ ...game.level, guide: undefined }) : game, win);
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

function paintPicture(ctx: CanvasRenderingContext2D, game: Attempt, win: Win): void {
  ctx.lineJoin = 'round';
  ctx.textBaseline = 'alphabetic';
  paintBarnWall(ctx);
  paintPaper(ctx);
  paintSign(ctx);
  paintTitle(ctx, win);
  const bottom = paintBoard(ctx, game);
  paintScore(ctx, win, bottom + 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = P.cream;
  ctx.font = font(600, 36);
  ctx.fillText(ADDRESS, PICTURE.w / 2, PICTURE.h - 40);
}

/** The red boards the paper is pinned to. */
function paintBarnWall(ctx: CanvasRenderingContext2D): void {
  const { w, h } = PICTURE;
  ctx.fillStyle = P.barn;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(43, 26, 18, 0.22)';
  for (let x = 88; x < w; x += 113) ctx.fillRect(x, 0, 5, h);
}

/** Cut out with scissors: the edges run almost straight. The wobble is made of waves, so it is the same every time. */
function paperPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wobble: number): void {
  const off = (d: number) => wobble * (Math.sin(d / 71) + 0.6 * Math.sin(d / 29 + 1));
  const step = 24;
  ctx.beginPath();
  for (let d = 0; d < w; d += step) ctx.lineTo(x + d, y + off(d));
  for (let d = 0; d < h; d += step) ctx.lineTo(x + w + off(d + 500), y + d);
  for (let d = 0; d < w; d += step) ctx.lineTo(x + w - d, y + h + off(d + 900));
  for (let d = 0; d < h; d += step) ctx.lineTo(x + off(d + 1700), y + h - d);
  ctx.closePath();
}

/** Fill the current path with a hard shadow under it, like the cards in the game. */
function cutOut(ctx: CanvasRenderingContext2D, path: () => void, fill: string, drop: number): void {
  ctx.save();
  ctx.translate(drop, drop);
  path();
  ctx.fillStyle = 'rgba(43, 18, 12, 0.4)';
  ctx.fill();
  ctx.restore();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintPaper(ctx: CanvasRenderingContext2D): void {
  cutOut(ctx, () => paperPath(ctx, PAPER.x, PAPER.y, PAPER.w, PAPER.h, 2.6), P.cream, 14);
}

/** The game's name on a wooden sign, nailed over the top edge of the paper. */
function paintSign(ctx: CanvasRenderingContext2D): void {
  const [w, h] = [620, 118];
  ctx.save();
  ctx.translate(PICTURE.w / 2, 98);
  ctx.rotate(-0.014);
  const path = () => paperPath(ctx, -w / 2, -h / 2, w, h, 1.4);
  cutOut(ctx, path, P.wood, 9);
  ctx.save();
  path();
  ctx.clip();
  ctx.fillStyle = 'rgba(107, 67, 31, 0.24)';
  for (const y of [-22, 20]) ctx.fillRect(-w / 2, y, w, 4);
  ctx.restore();
  path();
  ctx.strokeStyle = P.woodEdge;
  ctx.lineWidth = 6;
  ctx.stroke();
  for (const x of [-w / 2 + 34, w / 2 - 34]) {
    ctx.beginPath();
    ctx.arc(x, 0, 9, 0, TAU);
    ctx.fillStyle = '#f3e4bb';
    ctx.fill();
    ctx.strokeStyle = '#6b431f';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = P.eye;
  ctx.textAlign = 'center';
  ctx.font = font(700, 68);
  ctx.fillText('Chicken Scratch', 0, 23);
  ctx.restore();
}

/** To the left, clear of the hen on the right. */
function paintTitle(ctx: CanvasRenderingContext2D, { number, title, daily }: Win): void {
  const measure = (text: string, size: number) => {
    ctx.font = font(700, size);
    return ctx.measureText(text).width;
  };
  const { size, lines } = fitTitle(title, [76, 66, 56, 46], TITLE_W, measure);
  ctx.textAlign = 'left';
  // Two lines need the room of the one above.
  const last = 338;
  const top = last - (lines.length - 1) * (size + 4);
  ctx.fillStyle = P.barn;
  ctx.font = font(600, 40);
  ctx.fillText(daily ? `Daily puzzle, ${daily}` : number === undefined ? 'A player\u2019s own level' : `Level ${number}`, BOARD.x + 4, top - size - (lines.length > 1 ? 4 : 10));
  ctx.fillStyle = P.eye;
  ctx.font = font(700, size);
  // The last resort for a glyph that is wider than measured: squeeze it, never let it out of the frame.
  lines.forEach((line, i) => ctx.fillText(line, BOARD.x + 2, top + i * (size + 4), TITLE_W));
}

/** The board as it stands, in a dark frame with the player's hen standing on it. Returns where it ends. */
function paintBoard(ctx: CanvasRenderingContext2D, game: Attempt): number {
  const view = makeView(BOARD.w, 1);
  const crop = Math.round(CROP * view.scale);
  const h = view.height - crop;
  const { x, y, w } = BOARD;
  // Of a board that is taller than that, the part where the hen is.
  const camera = new Camera(game.height);
  camera.snap(game);
  const low = game.level.tall ? camera.low : undefined;
  const whole = makeView(BOARD.w, 1, game.height);
  const mat = document.createElement('canvas');
  const live = document.createElement('canvas');
  paintStatic(mat, game, whole, game.daynight?.turns && game.daynight.now === 'night');
  const under = mat.getContext('2d')!;
  toWorldSpace(under, whole);
  paintTraces(under, game);
  new LivePainter(live, view).paint(game, { clock: 0, low, bare: true });

  ctx.save();
  const r = 88;
  // Feet on the frame.
  ctx.translate(x + w - r - 20, y - 8 - r);
  ctx.scale(-r, -r);
  ctx.lineCap = 'round';
  paintHen(ctx, 1, currentOutfit());
  ctx.restore();

  cutOut(ctx, () => paperPath(ctx, x - 10, y - 10, w + 20, h + 20, 0.9), P.timber, 8);
  const down = (game.height - BOARD_H - (low ?? 0)) * view.scale;
  ctx.drawImage(mat, 0, down + crop, w, h, x, y, w, h);
  ctx.drawImage(live, 0, crop, w, h, x, y, w, h);
  return y + h + 10;
}

/** Where each shape was drawn, how far a slingshot was pulled and where the player cut, whistled or put something, as a faint dashed line: by the time the level is won it may have ended up anywhere. */
function paintTraces(ctx: CanvasRenderingContext2D, { level, inputs }: Attempt): void {
  ctx.setLineDash([0.18, 0.2]);
  for (const input of inputs) {
    if (input.type === 'shot') paintPullTrace(ctx, pullMark(level, input.pull.sling, input.pull.to));
    if (input.type === 'cut') paintCutTrace(ctx, input);
    if (input.type === 'whistle' || input.type === 'place') {
      ctx.beginPath();
      if (input.type === 'whistle') whistleTrace(ctx, input.at);
      else ctx.arc(...input.at, 0.4, 0, TAU);
      chalk(ctx);
      continue;
    }
    // A line each: every one of them adds its own path.
    if (input.type === 'hop' || input.type === 'swap' || input.type === 'frost' || input.type === 'scare' || input.type === 'rewind' || input.type === 'gust' || input.type === 'clone' || input.type === 'flip') {
      ctx.beginPath();
      if (input.type === 'hop') hopTrace(ctx, input.at);
      if (input.type === 'swap') swapTrace(ctx, input);
      if (input.type === 'frost') frostTrace(ctx, input.at);
      if (input.type === 'scare') scareTrace(ctx, input.at);
      if (input.type === 'rewind') rewindTrace(ctx, input.at);
      if (input.type === 'gust') gustTrace(ctx, input);
      if (input.type === 'clone') cloneTrace(ctx, input.at);
      if (input.type === 'flip') flipTrace(ctx, input.at);
      chalk(ctx);
      continue;
    }
    if (input.type !== 'shape') continue;
    ctx.beginPath();
    for (const line of level.mirror ? [input.points, reflect(input.points)] : [input.points, ...copiesOf(level, input.points)]) {
      const [first] = line;
      if (input.length < 2 * DOT_R) {
        ctx.moveTo(first[0] + dotOf(input.pen), first[1]);
        ctx.arc(first[0], first[1], dotOf(input.pen), 0, TAU);
      } else line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    }
    chalk(ctx, penTrace(input.pen));
  }
  ctx.setLineDash([]);
}

/** Go along the path in white, with a dark edge. */
function chalk(ctx: CanvasRenderingContext2D, wide = 1): void {
  ctx.strokeStyle = 'rgba(58, 36, 24, 0.55)';
  ctx.lineWidth = 0.13 * wide;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 250, 240, 0.95)';
  ctx.lineWidth = 0.07 * wide;
  ctx.stroke();
}

/** An icon of 20 by 20 around a point. */
function icon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, paint: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  ctx.translate(-10, -10);
  ctx.lineWidth = 1.4;
  paint();
  ctx.restore();
}

function paintScore(ctx: CanvasRenderingContext2D, { result }: Win, y: number): void {
  const star = new Path2D(STAR_SHAPE);
  for (let i = 0; i < 3; i++) {
    icon(ctx, BOARD.x + 52 + i * 104, y - (i === 1 ? 6 : 0), 108, () => {
      const on = i < result.stars;
      ctx.fillStyle = on ? COLORS.mark : 'rgba(43, 26, 18, 0.07)';
      ctx.fill(star);
      ctx.strokeStyle = on ? '#9a7414' : 'rgba(43, 26, 18, 0.3)';
      ctx.stroke(star);
    });
  }
  const right = BOARD.x + BOARD.w;
  let edge = right;
  if (result.bonus) {
    icon(ctx, right - 46, y - 2, 104, () => {
      ctx.lineCap = 'round';
      ctx.fillStyle = FEATHER_BLUE.vane;
      ctx.strokeStyle = FEATHER_BLUE.quill;
      const vane = new Path2D(FEATHER_SHAPE.vane);
      ctx.fill(vane);
      ctx.stroke(vane);
      ctx.stroke(new Path2D(FEATHER_SHAPE.quill));
    });
    edge -= 128;
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = P.eye;
  ctx.font = font(700, 60);
  ctx.fillText(result.star === undefined ? shapesText(result.shapes) : `star ${result.star ? 'touched' : 'missed'}`, edge, y - 2);
  ctx.fillStyle = SOFT;
  ctx.font = font(600, 46);
  ctx.fillText(timeText(result.time), edge, y + 52);
}
