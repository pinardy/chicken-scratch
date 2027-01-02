import { currentOutfit } from '../../game/flock';
import { CATALOG, KINDS, type Kind } from '../../editor/catalog';
import { boundsOf } from '../../editor/shapes';
import { Game } from '../../game/engine';
import { paintStatic } from '../../game/render/backdrop';
import { LivePainter } from '../../game/render/live';
import { MAX_DPR, makeView, type View } from '../../game/render/theme';
import { BOARD_H, type LevelDef, type PieceDef } from '../../game/types';

/**
 * Pictures of levels, painted by the game's own renderer from an attempt that never starts. What the author
 * sees while building is what the player will see.
 */
export class Scene {
  readonly view: View;
  private readonly painter: LivePainter;

  constructor(
    private readonly mat: HTMLCanvasElement,
    live: HTMLCanvasElement,
    /** In CSS pixels. */
    readonly width: number,
  ) {
    this.view = makeView(width, Math.min(window.devicePixelRatio || 1, MAX_DPR));
    this.painter = new LivePainter(live, this.view);
  }

  paint(level: LevelDef): void {
    const game = attempt(level);
    // Can't happen with a level that has been validated. If it ever does, the last good picture stays up.
    if (!game) return;
    paintStatic(this.mat, game, this.view);
    this.painter.paint(game, { clock: 0, dim: true });
  }
}

/** An attempt at the level, or null if the engine won't take it. */
export function attempt(level: LevelDef): Game | null {
  try {
    return new Game(level);
  } catch {
    return null;
  }
}

/** A small picture of a whole level, on one canvas. */
export function paintThumb(canvas: HTMLCanvasElement, level: LevelDef, width: number): void {
  const live = document.createElement('canvas');
  new Scene(canvas, live, width).paint(level);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(live, 0, 0);
}

// ------------------------------------------------------------ palette pictures

/** Sizes that make a recognisable picture. The rest of the piece is as it comes from the catalogue. */
const SAMPLE: Partial<Record<Kind, Partial<PieceDef>>> = {
  basket: { shape: { kind: 'cup', w: 1.7, h: 1.25, t: 0.2 } },
  shelf: { shape: { kind: 'box', w: 1.9, h: 0.32 } },
  slope: { shape: { kind: 'poly', points: [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45]] } },
  plank: { shape: { kind: 'plank', w: 1.9, h: 0.24 }, angle: 14 },
  seesaw: { shape: { kind: 'plank', w: 2, h: 0.2, lip: 0.25 }, angle: -14 },
  fan: { shape: { kind: 'box', w: 0.7, h: 1.4 }, wind: { reach: 1.4, push: 9 } },
  trampoline: { shape: { kind: 'box', w: 1.7, h: 0.5 } },
  fox: { faces: undefined },
  gate: { shape: { kind: 'box', w: 0.5, h: 1.7 } },
  belt: { shape: { kind: 'box', w: 1.9, h: 0.45 } },
  mill: { shape: { kind: 'mill', r: 0.95, sails: 4 } },
  oneway: { shape: { kind: 'box', w: 1.7, h: 0.26 } },
  turnstile: { shape: { kind: 'mill', r: 0.95, sails: 4 }, angle: 45 },
  cart: { shape: { kind: 'cart', w: 2, h: 1.6 } },
  lift: { shape: { kind: 'box', w: 1.7, h: 0.25 } },
  snips: { shape: { kind: 'box', w: 1.9, h: 1 } },
  pane: { shape: { kind: 'box', w: 0.45, h: 1.7 } },
  thin: { shape: { kind: 'box', w: 1.9, h: 0.26 } },
  domino: { shape: { kind: 'box', w: 0.5, h: 1.7 }, angle: -14 },
  goat: { faces: 'right' },
  mole: { shape: { kind: 'box', w: 1.9, h: 0.8 } },
  pig: { faces: 'right' },
  cannon: { angle: 40 },
  geyser: { geyser: { every: 4, lasts: 1.5, high: 1.1 } },
  wand: { wand: { every: 3, size: 0.45 } },
  dog: { faces: 'right' },
  sheep: { faces: 'right' },
  cable: { shape: { kind: 'box', w: 0.3, h: 1.8 }, cable: { to: [0, 0] } },
  gondola: { shape: { kind: 'cup', w: 1.6, h: 0.9, t: 0.14 }, hangs: 0.6 },
  airship: { shape: { kind: 'cup', w: 0.74, h: 0.42, t: 0.08 } },
  whirl: { shape: { kind: 'box', w: 1.1, h: 1.9 } },
  silo: { shape: { kind: 'box', w: 1.2, h: 1.7 } },
  door: { shape: { kind: 'box', w: 0.6, h: 1.8 } },
  cage: { shape: { kind: 'box', w: 1.6, h: 1.8 } },
  bloom: { shape: { kind: 'box', w: 1.7, h: 0.5 } },
  // Smaller than any that can be built, so that all of it fits: post, beam, pans and dial.
  scale: { shape: { kind: 'box', w: 0.3, h: 1.1 }, scale: { arm: 0.78, drop: 0.5 } },
  spotlight: { shape: { kind: 'box', w: 0.9, h: 0.9 }, angle: -40 },
  bud: { shape: { kind: 'box', w: 1.2, h: 1.2 } },
  // He looks to where he takes things.
  crow: { drops: [99, 0] },
  // No marker for how far it can fall.
  egg: { fragile: undefined },
  hatcher: { fragile: undefined },
};
/** How far apart two hens on one string are on theirs (m). */
const MATE = 1.35;
/** Spacing of the pieces on the sheet, in metres, and its size in pixels. */
const CELL = { w: 2.5, h: 2.3 };
const SHEET_W = 480;
/** As tall as it takes for every kind to have a cell. */
const SHEET_H = Math.max(BOARD_H, Math.ceil(KINDS.length / 4) * CELL.h);

interface Sheet {
  canvas: HTMLCanvasElement;
  /** Middle and width of each picture, in metres. */
  at: Map<Kind, { x: number; y: number; size: number }>;
  scale: number;
  outfit: unknown;
}
let sheet: Sheet | null = null;

/** One picture of every piece, painted together once. */
function pictures(): Sheet {
  if (sheet && sheet.outfit === currentOutfit()) return sheet;
  const at: Sheet['at'] = new Map();
  const pieces = KINDS.map((kind, i): PieceDef => {
    // Wind takes up room as well, so the fan stands to the left of its cell.
    const x = 1.25 + (i % 4) * CELL.w - (SAMPLE[kind]?.wind?.reach ?? 0) / 2;
    const y = 1.15 + Math.floor(i / 4) * CELL.h;
    // The live painter leaves fixed pieces to the backdrop, and here there is none.
    const p: PieceDef = { ...CATALOG[kind].make(), ...SAMPLE[kind], id: kind, x, y, fixed: false };
    if (p.pivot) p.pivot = [x, y];
    // Without the way it slides.
    if (p.gate) p.gate = { to: [x, y] };
    // With a bit of its wire.
    if (p.cable) p.cable = { to: [x + 1, y + 0.3] };
    if (p.whirl) p.whirl = { ...p.whirl, to: x };
    // With her mate, who is put there below.
    if (p.yoke) [p.x, p.yoke] = [x - MATE / 2, { to: 'mate', length: MATE * 1.15 }];
    if (p.hangs) p.y = y - 0.35;
    if (p.soars) p.y = y - 0.85;
    if (p.geyser) p.y = y - 0.6;
    if (p.wand) p.y = y - 0.45;
    if (p.dye) p.y = y + 0.6;
    // With its wheel just above it, and both in the middle of the cell.
    if (p.lift) [p.y, p.lift] = [y - 0.6, { top: y + 0.45 }];
    // With its dial, which stands over the beam.
    if (p.scale) p.y = y - 0.5;
    // With the Zs over his head.
    if (p.naps) [p.x, p.y] = [x + 0.35, y - 0.6];
    const b = boundsOf(p);
    if (p.naps) [b.x0, b.y1] = [x - 0.9, y + 0.85];
    // With her Zs, and the arrow that says which way she goes.
    if (p.walks) [b.x0, b.x1, b.y1] = [b.x0 - 0.3, b.x1 + 0.7, b.y1 + 0.65];
    if (p.yoke) b.x1 += MATE;
    if (p.lift) b.y1 = y + 0.95;
    if (p.scale) b.y1 = y + 1.05;
    // The arrows round a motor.
    if (p.hub) [b.x0, b.x1] = [b.x0 - 0.25, b.x1 + 0.25];
    const x1 = b.x1 + (p.wind?.reach ?? 0);
    // With the jet, which stands over its lower half.
    if (p.geyser) b.y1 = y + 0.95;
    // With a stub of its beam.
    if (p.beam) [b.x1, b.y1] = [b.x1 + 0.35, b.y1 + 0.45];
    if (p.wand) b.y1 += 0.95;
    // And the shower, that only gets as far as the end of its cell.
    if (p.dye) b.y0 = y - 0.95;
    at.set(kind, { x: (b.x0 + x1) / 2, y: (b.y0 + b.y1) / 2, size: Math.max(x1 - b.x0, b.y1 - b.y0) + 0.25 });
    return p;
  });
  for (const p of pieces.filter((q) => q.yoke)) pieces.push({ ...p, id: p.yoke!.to, x: p.x + MATE, yoke: undefined });
  const canvas = document.createElement('canvas');
  const view = makeView(SHEET_W, Math.min(window.devicePixelRatio || 1, MAX_DPR), SHEET_H);
  const game = attempt({ id: 'sheet', tall: SHEET_H, title: '', difficulty: 'easy', goal: '', hint: '', pieces, win: [], hold: 0, par: { time: 1, shapes: 1 } });
  if (game?.hatching) game.hatching.ring = false;
  if (game?.popcorn) game.popcorn.ring = false;
  if (game?.vines) game.vines.pictured = true;
  if (game?.beams) game.beams.pictured = true;
  if (game?.daynight) game.daynight.pictured = true;
  for (const pot of game?.paint?.pots ?? []) pot.far.fill(1.1);
  if (game) new LivePainter(canvas, view).paint(game, { clock: 0 });
  return (sheet = { canvas, at, scale: view.scale, outfit: currentOutfit() });
}

export function paintPiece(canvas: HTMLCanvasElement, kind: Kind, size: number): void {
  const px = Math.round(size * Math.min(window.devicePixelRatio || 1, MAX_DPR));
  canvas.width = canvas.height = px;
  const { canvas: from, at, scale } = pictures();
  const p = at.get(kind)!;
  // Small things look small next to big ones, but not so small that they can't be made out.
  const m = Math.max(p.size, 1.15);
  canvas.getContext('2d')!.drawImage(from, (p.x - m / 2) * scale, (SHEET_H - p.y - m / 2) * scale, m * scale, m * scale, 0, 0, px, px);
}
