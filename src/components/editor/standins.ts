import type { LevelDef } from '../../game/types';

/**
 * STAND-INS for things the game's own renderer can't paint yet. Everything else in the editor is painted by
 * the game itself, so once it paints ponds this file and its one use in scene.ts can go.
 *
 * (Eggs need nothing here: they go through `drawPiece` like every other piece, whatever it makes of them.)
 */
export function paintWater(ctx: CanvasRenderingContext2D, level: LevelDef): void {
  for (const { x, y, w, h } of level.water ?? []) {
    ctx.fillStyle = 'rgba(58, 138, 190, 0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(x, y + h - 0.06, w, 0.06);
  }
}
