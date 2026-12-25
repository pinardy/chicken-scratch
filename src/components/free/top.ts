import type { FreeGame } from '../../free/freeGame';
import { shift } from '../../editor/ops';
import type { DrawnShape } from '../../game/engine';
import { LivePainter } from '../../game/render/live';
import { BOARD_ASPECT, COLORS, MAX_DPR, P, makeView, toWorldSpace, type View } from '../../game/render/theme';
import { STROKE_W } from '../../game/stroke';
import type { LevelDef, PieceDef, Vec } from '../../game/types';
import { paintMarks } from '../editor/marks';
import { attempt } from '../editor/scene';

/** The canvas over the board: what the player is carrying, and what they have picked out. Both painted by others. */
export class Top {
  private painter: LivePainter | null = null;
  private view: View | null = null;
  private width = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  private ready(): { painter: LivePainter; view: View } {
    const w = this.canvas.clientWidth || Math.round(this.canvas.clientHeight * BOARD_ASPECT);
    if (!this.painter || !this.view || w !== this.width) {
      this.width = w;
      this.view = makeView(w, Math.min(window.devicePixelRatio || 1, MAX_DPR));
      this.painter = new LivePainter(this.canvas, this.view);
    }
    return { painter: this.painter, view: this.view };
  }

  /** A piece in the hand, with its middle at p. */
  piece(level: LevelDef, def: PieceDef, [x, y]: Vec): void {
    // The live painter leaves what is nailed down to the backdrop, and there is none here.
    const inHand: PieceDef = { ...shift(def, x, y), fixed: false, fragile: undefined };
    const game = attempt({ ...level, water: undefined, mud: undefined, upside: undefined, pieces: [inHand], free: true });
    if (game) this.ready().painter.paint(game, { clock: 0 });
  }

  /** A drawn shape in the hand, on a board of its own. */
  shape(game: FreeGame): void {
    this.ready().painter.paint(game, { clock: 0 });
  }

  /** The dashed outline around a piece. */
  around(level: LevelDef, def: PieceDef): void {
    const { view } = this.ready();
    paintMarks(this.canvas, view, { level: { ...level, pieces: [def], win: [], lose: [], zones: [] }, sel: def.id, names: false, handles: [], guides: {} });
  }

  /** The same for a drawn shape: an edge of light along it. */
  halo(game: FreeGame, d: DrawnShape): void {
    const { view } = this.ready();
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    toWorldSpace(ctx, view);
    const { points } = game.lineNow(d, '');
    ctx.beginPath();
    // A dot is a line to where it already is: that still has round ends.
    [points[0], ...points].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [width, color] of [[0.36, P.eye], [0.29, COLORS.mark]] as const) {
      ctx.lineWidth = STROKE_W + width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    // Only its edge is left, so that the line itself can be seen.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = STROKE_W + 0.14;
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }

  clear(): void {
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
