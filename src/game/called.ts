import { isAsleep } from './animals';
import type { PieceDef } from './types';

/**
 * What a loose piece is called, for a screen reader: the same words as the editor's (editor/catalog.ts), which is far too much to fetch
 * for a game. Only what can lie about loose is in here, as that is what the tools work on. tests/pickByKeys.test.ts holds the two together.
 */
export function calledLoose(def: PieceDef): string {
  const { shape, skin } = def;
  if (def.magnet) return 'magnet';
  if (def.metal) return shape.kind === 'cup' ? 'bucket' : shape.kind === 'ball' ? 'cannonball' : 'iron weight';
  if (def.breaks) return skin === 'glass' ? 'pane' : 'crate';
  if (def.snaps) return 'thin plank';
  if (def.melts) return 'block of ice';
  if (def.lift) return 'lift';
  if (def.rocket) return 'rocket';
  if (def.fire) return 'fire';
  if (def.battery) return 'battery';
  if (def.lamp) return 'lantern';
  if (def.hangs) return 'gondola';
  if (def.soars) return 'hot-air balloon';
  if (def.hatches) return 'hatching egg';
  if (def.pours) return 'watering can';
  if (def.key) return 'key';
  if (def.jelly) return 'jelly';
  if (def.walks) return 'sleepwalking hen';
  if (def.yoke) return 'yoked hen';
  if (def.rival) return 'rooster';
  if (def.scarecrow) return 'scarecrow';
  if (skin === 'domino') return 'domino';
  if (def.pops || skin === 'kernel') return 'kernel of popcorn';
  if (shape.kind === 'ball') return skin === 'snow' ? 'snowball' : skin === 'chick' || skin === 'egg' ? skin : 'hen';
  if (shape.kind === 'cup') return 'basket';
  if (shape.kind === 'cart') return 'house on wheels';
  if (shape.kind === 'tractor') return def.drives ? 'tractor' : 'trailer';
  if (shape.kind === 'dog') return isAsleep(def) ? 'sleeping dog' : 'sheepdog';
  if (shape.kind === 'pig' || shape.kind === 'sheep' || shape.kind === 'goat' || shape.kind === 'fox' || shape.kind === 'crow') return shape.kind;
  if (def.pivot) return 'seesaw';
  return shape.kind === 'box' && (skin ?? 'hay') === 'hay' ? 'hay bale' : shape.kind === 'poly' ? 'block' : 'plank';
}
