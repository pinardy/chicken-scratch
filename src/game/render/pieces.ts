import { animalParts, isAnimal } from '../animals';
import { isBeltPiece } from '../belts';
import { canOutline } from '../cans';
import { isIcy } from '../coat';
import { isCart } from '../carts';
import type { Pose } from '../engine';
import { currentOutfit } from '../flock';
import { isGatePiece } from '../gates';
import { isHub } from '../gears';
import { hatches } from '../hatching';
import { isLock } from '../keys';
import { isMill } from '../mills';
import { isOneway } from '../oneway';
import { isCorn } from '../popcorn';
import { isTurnstile } from '../turnstile';
import { isOnFeet } from '../walkers';
import type { PieceDef, Skin, Vec } from '../types';
import { isYardPiece } from '../yard';
import { looksLeft } from '../yokes';
import { paintSpotlight } from './beam';
import { paintBattery, paintBulb } from './bulb';
import { bellPath } from './bell';
import { hivePath } from './bees';
import { paintCan } from './can';
import { cartPath } from './cart';
import { paintDomino } from './domino';
import { eggPath, eggRadius, paintEgg } from './egg';
import { paintTag } from './flame';
import { paintHat, paintPlumage } from './hen';
import { paintPane } from './glass';
import { paintIce } from './ice';
import { paintBlock } from './iceBlock';
import { jellyPath, paintJelly } from './jelly';
import { keyPath, paintKey } from './keys';
import { paintLantern } from './lantern';
import { paintIron, paintPail } from './magnet';
import { paintSnowball, paintSnowCap } from './snow';
import { paintRod } from './storm';
import { paintOneway } from './oneway';
import { paintPlanet } from './planets';
import { cornPath } from './popcorn';
import { COLORS, P, SH, TAU } from './theme';
import { halfPath, paintHalfNail, paintThin } from './thin';
import { tractorPath } from './tractor';
import { paintTub } from './zip';

function skinOf(def: PieceDef): Skin {
  if (def.skin) return def.skin;
  switch (def.shape.kind) {
    case 'ball':
      return 'hen';
    case 'cup':
      return 'basket';
    case 'plank':
      return 'plank';
    case 'box':
      return def.fixed ? 'timber' : 'hay';
    default:
      return 'timber';
  }
}

/**
 * Which layer paints a piece with `drawPiece`: the static one what is nailed down, the live one what can move or
 * go to pieces. Null for the kinds that have a painter of their own (yard.ts, gates.ts, daynight.ts, belts.ts, burrow.ts, mushrooms.ts, crate.ts, glass.ts, fire.ts,
 * airship.ts, drops.ts, mill.ts, turnstile.ts, gears.ts, cart.ts, sling.ts, snips.ts, mole.ts, geyser.ts, bubbles.ts, whirl.ts, bellows.ts, rocket.ts, lift.ts, scales.ts, animals.ts, hush.ts, follower.ts, bees.ts, bell.ts, beam.ts, hatching.ts, vine.ts, grain.ts, paint.ts, keys.ts, zip.ts and popcorn.ts, and live.ts for stars).
 */
export function layerOf(def: PieceDef): 'static' | 'live' | null {
  if (def.silo || def.inkDrop) return null;
  if (def.scarecrow || def.lever) return null;
  if (def.shape.kind === 'star' || def.breaks !== undefined || def.burrow || def.mushroom || def.fire || isYardPiece(def) || isGatePiece(def)) return null;
  if (def.firefly || def.blooms || def.soars || isLock(def) || def.cable || def.dye || def.vine || def.bees || def.bell || def.bud || isBeltPiece(def) || isOnFeet(def) || hatches(def) || isCorn(def) || isMill(def) || isTurnstile(def) || isCart(def) || def.shape.kind === 'tractor' || def.sling || def.snips || def.mole || def.cannon || def.geyser || def.wand || def.whirl || def.bellows || def.rocket || def.lift || def.scale || isHub(def) || isAnimal(def.shape)) return null;
  return def.fixed && def.fragile === undefined && !def.burns && !def.snaps && !def.melts ? 'static' : 'live';
}

/**
 * Draw one piece. The silhouette is always exactly the collision shape; all the
 * character (comb, beak, weave, straw) is painted inside it, clipped to it. The one exception
 * is a hen's hat, which may stick out a little (see hen.ts).
 */
export function drawPiece(ctx: CanvasRenderingContext2D, def: PieceDef, pose: Pose, pass: 'shadow' | 'body'): void {
  if (def.jelly) return paintJelly(ctx, def, pose, pass);
  ctx.save();
  if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  piecePath(ctx, def);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    if (def.metal && def.shape.kind === 'cup') paintPail(ctx, def.shape, pose);
    return;
  }
  // Two hens on a string look at each other.
  if (looksLeft(def)) ctx.scale(-1, 1);
  if (def.metal || def.magnet) {
    ctx.save();
    const edge = paintIron(ctx, def);
    ctx.restore();
    piecePath(ctx, def);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (def.key) {
    paintKey(ctx, def, pose);
    ctx.restore();
    return;
  }
  if (def.planet) {
    paintPlanet(ctx, def);
    ctx.restore();
    return;
  }
  if (isOneway(def)) {
    paintOneway(ctx, def);
    ctx.restore();
    return;
  }
  if (isIcy(def)) {
    paintIce(ctx, def, pose, () => piecePath(ctx, def));
    ctx.restore();
    return;
  }
  if (def.melts || def.skin === 'glass') {
    (def.melts ? paintBlock : paintPane)(ctx, def);
    ctx.restore();
    return;
  }
  const skin = skinOf(def);
  let edge: string = P.woodEdge;
  ctx.save();
  if (def.lamp && def.shape.kind === 'box') edge = paintLantern(ctx, def);
  else if (def.beam) edge = paintSpotlight(ctx, def);
  else if (def.rod) edge = paintRod(ctx, def);
  else if (def.battery) edge = paintBattery(ctx, def);
  else if (def.bulb) edge = paintBulb(ctx, def);
  else if (def.hangs) edge = paintTub(ctx, def);
  else if (def.pours) edge = paintCan(ctx, def);
  else if (def.snaps || def.half) edge = paintThin(ctx, def);
  else switch (skin) {
    case 'hen':
      edge = paintPlumage(ctx, birdRadius(def), currentOutfit());
      break;
    case 'chick':
      edge = paintChick(ctx, birdRadius(def));
      break;
    case 'egg':
      edge = paintEgg(ctx, eggRadius(def));
      break;
    case 'basket':
      edge = paintBasket(ctx, def);
      break;
    case 'hay':
      edge = paintHay(ctx, def);
      break;
    case 'domino':
      edge = paintDomino(ctx, def);
      break;
    case 'plank':
      edge = paintPlank(ctx, def);
      break;
    case 'timber':
      edge = paintTimber(ctx, def);
      break;
    case 'snow':
      edge = paintSnowball(ctx, birdRadius(def), pose.a);
      break;
  }
  ctx.restore();
  if (def.coat === 'snow') paintSnowCap(ctx, def, pose.a);
  piecePath(ctx, def);
  ctx.strokeStyle = edge;
  ctx.lineWidth = skin === 'timber' ? 0.035 : 0.045;
  ctx.stroke();
  if (def.half?.hangs) paintHalfNail(ctx, def);
  if (def.burns && def.shape.kind !== 'ball') paintTag(ctx, def);
  // One light as a feather wears that (talents.ts).
  if (skin === 'hen' && def.talent !== 'feather') paintHat(ctx, birdRadius(def), currentOutfit().hat);
  ctx.restore();
}

function birdRadius(def: PieceDef): number {
  return def.shape.kind === 'ball' ? def.shape.r : 0.4;
}

/** Each painter is called with the silhouette as the current path. It fills, clips, adds detail, and returns the edge colour. */

function paintChick(ctx: CanvasRenderingContext2D, r: number): string {
  ctx.fillStyle = P.chick;
  ctx.fill();
  ctx.clip();
  // Belly.
  ctx.beginPath();
  ctx.ellipse(-0.05 * r, -0.52 * r, 0.62 * r, 0.42 * r, 0, 0, TAU);
  ctx.fillStyle = P.chickBelly;
  ctx.fill();
  // A tuft of down instead of a comb.
  ctx.beginPath();
  ctx.moveTo(-0.02 * r, 1.0 * r);
  ctx.lineTo(-0.14 * r, 0.7 * r);
  ctx.moveTo(0.1 * r, 1.0 * r);
  ctx.lineTo(0.08 * r, 0.72 * r);
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.08 * r;
  ctx.stroke();
  // Wing.
  ctx.beginPath();
  ctx.arc(-0.32 * r, -0.08 * r, 0.36 * r, Math.PI * 1.08, Math.PI * 1.88);
  ctx.stroke();
  // Beak.
  ctx.beginPath();
  ctx.moveTo(0.5 * r, 0.22 * r);
  ctx.lineTo(0.97 * r, 0.03 * r);
  ctx.lineTo(0.5 * r, -0.14 * r);
  ctx.closePath();
  ctx.fillStyle = P.chickBeak;
  ctx.fill();
  // Eye with a glint.
  ctx.beginPath();
  ctx.arc(0.22 * r, 0.3 * r, 0.12 * r, 0, TAU);
  ctx.fillStyle = P.eye;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.26 * r, 0.34 * r, 0.045 * r, 0, TAU);
  ctx.fillStyle = '#fff';
  ctx.fill();
  return P.strawDeep;
}

function paintBasket(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = P.wicker;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'cup') return P.wickerDark;
  const { w, h, t } = def.shape;
  // Weave: two sets of diagonals.
  ctx.beginPath();
  for (let d = -w - h; d < w + h; d += 0.2) {
    ctx.moveTo(d - h / 2, -h / 2);
    ctx.lineTo(d + h / 2, h / 2);
    ctx.moveTo(d + h / 2, -h / 2);
    ctx.lineTo(d - h / 2, h / 2);
  }
  ctx.strokeStyle = P.wickerDark;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.035;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Bound rim at the top of each wall.
  ctx.fillStyle = P.wickerRim;
  ctx.fillRect(-w / 2, h / 2 - 0.14, t, 0.14);
  ctx.fillRect(w / 2 - t, h / 2 - 0.14, t, 0.14);
  return P.wickerDark;
}

function paintHay(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'box') return P.strawDeep;
  const { w, h } = def.shape;
  // Stalks: short strokes in staggered rows.
  ctx.beginPath();
  const rows = Math.max(3, Math.round(h / 0.16));
  for (let i = 0; i < rows; i++) {
    const y = -h / 2 + ((i + 0.5) * h) / rows;
    for (let x = -w / 2 - (i % 2) * 0.14; x < w / 2; x += 0.3) {
      ctx.moveTo(x + 0.03, y);
      ctx.lineTo(x + 0.2, y + (i % 3 === 0 ? 0.03 : -0.02));
    }
  }
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  // Two bands of twine.
  ctx.beginPath();
  for (const x of [-w * 0.24, w * 0.24]) {
    ctx.moveTo(x, -h / 2);
    ctx.lineTo(x, h / 2);
  }
  ctx.strokeStyle = P.twine;
  ctx.lineWidth = 0.055;
  ctx.lineCap = 'butt';
  ctx.stroke();
  return P.strawDeep;
}

function paintPlank(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = P.wood;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind === 'plank' || def.shape.kind === 'box') {
    const { w, h } = def.shape;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h * 0.14);
    ctx.lineTo(w * 0.2, h * 0.14);
    ctx.moveTo(-w * 0.1, -h * 0.2);
    ctx.lineTo(w / 2, -h * 0.2);
    ctx.strokeStyle = P.woodEdge;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 0.025;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  return P.woodEdge;
}

function paintTimber(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = P.timber;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'box') return P.timberEdge;
  const { w, h } = def.shape;
  const along = w >= h;
  const len = along ? w : h;
  const thick = along ? h : w;
  // Work in a frame where x runs along the beam.
  if (!along) ctx.rotate(Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(-len / 2, thick * 0.18);
  ctx.lineTo(len * 0.15, thick * 0.18);
  ctx.moveTo(-len * 0.2, -thick * 0.2);
  ctx.lineTo(len / 2, -thick * 0.2);
  ctx.strokeStyle = P.timberGrain;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  // Nail heads: this piece is fixed to the board.
  if (len > 1) {
    ctx.fillStyle = P.nail;
    for (const x of [-len / 2 + 0.2, len / 2 - 0.2]) {
      ctx.beginPath();
      ctx.arc(x, 0, Math.min(0.05, thick * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return P.timberEdge;
}

function polygon(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function piecePath(ctx: CanvasRenderingContext2D, def: PieceDef): void {
  const s = def.shape;
  if (def.skin === 'egg' && !def.metal) return eggPath(ctx, eggRadius(def));
  if (isCorn(def)) return cornPath(ctx, def);
  if (def.key && def.shape.kind === 'box') return keyPath(ctx, def);
  if (def.half) return halfPath(ctx, def);
  if (def.jelly) return void jellyPath(ctx, def);
  if (def.bees) return hivePath(ctx, def);
  if (def.bell) return bellPath(ctx, def);
  ctx.beginPath();
  if (def.pours) return polygon(ctx, canOutline(def));
  switch (s.kind) {
    case 'ball':
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      break;
    case 'box':
      ctx.rect(-s.w / 2, -s.h / 2, s.w, s.h);
      break;
    case 'goat':
    case 'crow':
    case 'pig':
    case 'dog':
    case 'sheep':
      for (const part of animalParts(def)) polygon(ctx, part);
      break;
    case 'cart':
      cartPath(ctx, def);
      break;
    case 'tractor':
      tractorPath(ctx, def);
      break;
    case 'poly':
      polygon(ctx, s.points);
      break;
    case 'cup': {
      const { w, h, t } = s;
      polygon(ctx, [
        [-w / 2, h / 2],
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [w / 2 - t, h / 2],
        [w / 2 - t, -h / 2 + t],
        [-w / 2 + t, -h / 2 + t],
        [-w / 2 + t, h / 2],
      ]);
      break;
    }
    case 'plank': {
      const { w, h } = s;
      const lip = s.lip ?? 0;
      polygon(
        ctx,
        lip
          ? [
              [-w / 2, -h / 2],
              [w / 2, -h / 2],
              [w / 2, h / 2 + lip],
              [w / 2 - h, h / 2 + lip],
              [w / 2 - h, h / 2],
              [-w / 2 + h, h / 2],
              [-w / 2 + h, h / 2 + lip],
              [-w / 2, h / 2 + lip],
            ]
          : [
              [-w / 2, -h / 2],
              [w / 2, -h / 2],
              [w / 2, h / 2],
              [-w / 2, h / 2],
            ],
      );
      break;
    }
    case 'star':
      break;
  }
}
