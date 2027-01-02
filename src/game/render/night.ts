import type { Game, PieceInstance, Pose } from '../engine';
import { lightsOf, type Light } from '../lights';
import { BOARD_W, ROW, type Cond, type LevelDef, type PieceDef, type Rect, type Vec } from '../types';
import { isAnimal } from '../animals';
import { isHub } from '../gears';
import { isOneway } from '../oneway';
import { slingParts } from '../sling';
import { coneParts } from '../geyser';
import { cannonOutline } from '../cannon';
import { moundParts } from '../mole';
import { handleOutline } from '../snips';
import { scarecrowOutline } from '../scarecrows';
import { foxParts, type Fox } from '../yard';
import { airshipOutline } from './airship';
import { outlineOf, paintDrops } from './animals';
import { sunOf } from './backdrop';
import { paintNightSign } from './bell';
import { MOON_R, disc } from './dusk';
import { paintFloodMark } from './flood';
import { paintBubbleWays } from './bubbles';
import { paintWhirlWays } from './whirl';
import { paintBellowsWays } from './bellows';
import { paintNightJets, paintPlumes } from './geyser';
import { outlineChutes } from './chute';
import { outlineGrain } from './grain';
import { paintNightMirror } from './mirror';
import { paintNightPanels } from './panels';
import { hubPath } from './gears';
import { jellyPath } from './jelly';
import { onewayMarks } from './oneway';
import { paintNightMarks } from './paint';
import { piecePath } from './pieces';
import { outlineScales } from './scales';
import { outlineTalents } from './talents';
import { P, TAU, toWorldSpace, trace, type Overlay, type View } from './theme';
import { paintRings } from './planets';
import { paintUpside } from './upside';
import { outlineVines } from './vine';
import { outlineBow } from './zip';

/**
 * Night. The backdrop is a moonlit one (see dusk.ts), on which lit things look as they do by day. Over the board lies
 * the dark, on a canvas of its own that has holes in it where there is light.
 *
 * The dark is never a trick on the player. In it everything still has an outline, in moonlight; what the goal is about
 * has a golden one; and the eyes of birds and foxes shine. All of that is painted on the dark, not on the board, so it goes
 * where the light comes.
 */
const N = {
  dark: 'rgba(13, 17, 46, 0.66)',
  /** While a level is being built: enough to see that it is night. */
  dim: 'rgba(13, 17, 46, 0.24)',
  rim: 'rgba(176, 200, 246, 0.62)',
  rimGoal: 'rgba(255, 214, 110, 0.95)',
  wire: 'rgba(176, 200, 246, 0.28)',
  water: 'rgba(120, 196, 255, 0.7)',
  mud: 'rgba(214, 170, 124, 0.7)',
  warm: '255, 206, 112',
  edge: 'rgba(255, 222, 150, 0.55)',
};

/** From this share of its reach on, a light gives way to the dark. */
const SOFT = 0.74;

export class NightPainter {
  /** The dark with the outlines of what never moves, painted once, and the one of this frame. */
  private readonly still = document.createElement('canvas');
  private readonly now = document.createElement('canvas');
  private stillOf: { level: LevelDef; top: number; dim: boolean } | null = null;
  private readonly pose: Pose = { x: 0, y: 0, a: 0 };

  constructor(private readonly view: View) {
    for (const c of [this.still, this.now]) [c.width, c.height] = [view.width, view.height];
  }

  /** Lay the dark over the board. `ink` and `corn` paint those things once more: they can be seen in it. */
  paint(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, ink: (ctx: CanvasRenderingContext2D) => void, corn: (ctx: CanvasRenderingContext2D) => void): void {
    const { view, pose } = this;
    const dim = Boolean(overlay.dim);
    const s = this.stillOf;
    if (s?.level !== game.level || s.top !== view.top || s.dim !== dim) this.paintStill(game, dim);
    const lights = lightsOf(game).map((l) => ({ ...l, at: l.item ? posed(game.pose(l.item, pose)) : l.at }));

    const n = this.now.getContext('2d')!;
    n.setTransform(1, 0, 0, 1, 0, 0);
    n.globalCompositeOperation = 'copy';
    n.drawImage(this.still, 0, 0);
    n.globalCompositeOperation = 'source-over';
    toWorldSpace(n, view);
    if (!dim) {
      const goals = goalPieces(game.level);
      for (const p of game.pieces) if (!isStill(p.def) && p.body.isActive()) this.outline(n, game, p, goals.has(p.def.id));
      paintNightJets(n, game);
      outlineVines(n, game, N.rim);
      outlineScales(n, game, N.rim);
      outlineGrain(n, game, N.rim);
      outlineChutes(n, game, N.rim, pose);
      outlineTalents(n, game, N.rim, pose);
      paintNightMarks(n, game, pose);
      corn(n);
      n.globalAlpha = 0.7;
      ink(n);
      n.globalAlpha = 1;
      this.paintEyes(n, game);
    }
    // How far each light goes. Inside another light there is no edge to see.
    for (const l of lights) if (!isFuse(l)) circle(n, l, (n.lineWidth = 0.05) && N.edge);
    n.globalCompositeOperation = 'destination-out';
    for (const l of lights) {
      const g = n.createRadialGradient(l.at[0], l.at[1], 0, l.at[0], l.at[1], l.reach);
      g.addColorStop(0, '#000');
      g.addColorStop(SOFT, '#000');
      g.addColorStop(1, 'transparent');
      patch(n, l, g);
    }
    n.globalCompositeOperation = 'source-over';
    for (const l of lights) {
      // Firelight comes and goes a little. How far it reaches doesn't.
      const beat = l.fire ? 1 + 0.18 * Math.sin(overlay.clock * 9 + l.at[0] * 3) + 0.1 * Math.sin(overlay.clock * 15.7 + l.at[1]) : 1;
      const strength = (isFuse(l) ? 0.05 : 0.2) * beat;
      const g = n.createRadialGradient(l.at[0], l.at[1], 0, l.at[0], l.at[1], l.reach);
      g.addColorStop(0, `rgba(${N.warm}, ${strength})`);
      g.addColorStop(SOFT, `rgba(${N.warm}, ${strength * 0.6})`);
      g.addColorStop(1, `rgba(${N.warm}, 0)`);
      patch(n, l, g);
    }

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.now, 0, 0);
    ctx.restore();
  }

  private paintStill(game: Game, dim: boolean): void {
    const { view, still } = this;
    const { level } = game;
    this.stillOf = { level, top: view.top, dim };
    const c = still.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'copy';
    c.fillStyle = dim ? N.dim : N.dark;
    c.fillRect(0, 0, view.width, view.height);
    c.globalCompositeOperation = 'source-over';
    toWorldSpace(c, view);
    if (dim) return;
    // The moon shines through it, whatever may be in front of her.
    c.globalCompositeOperation = 'destination-out';
    disc(c, ...sunOf(level), MOON_R, '#000');
    c.globalCompositeOperation = 'source-over';
    if (game.mirror) paintNightMirror(c, game.height);
    if (game.panels) paintNightPanels(c, game);
    for (const r of level.noDraw ?? []) paintNightWire(c, r);
    for (const { x, y, w, h } of level.water ?? []) line(c, [x, y + h], [x + w, y + h], N.water, 0.07);
    if (level.flood) paintFloodMark(c, level.flood);
    for (const { x, y, w, h } of level.mud ?? []) line(c, [x, y + h], [x + w, y + h], N.mud, 0.07);
    if (level.upside) paintUpside(c, level.upside, true);
    if (game.planets) paintRings(c, game.planets.planets, true);
    line(c, [0, 0], [BOARD_W, 0], N.rim, 0.05);
    const goals = goalPieces(level);
    for (const p of game.pieces) if (isStill(p.def)) this.outline(c, game, p, goals.has(p.def.id));
    this.paintGoals(c, game);
    for (const { ends } of game.zip?.wires ?? []) line(c, ...ends, N.rim, 0.06);
    if (game.crows) paintDrops(c, game.crows);
    if (game.geysers) paintPlumes(c, game, true);
    if (game.bubbles) paintBubbleWays(c, game.bubbles, game.height, true);
    if (game.whirls) paintWhirlWays(c, game, true);
    if (game.bellows) paintBellowsWays(c, game, true);
  }

  /** Zones and height lines, brighter than they would be under the dark. */
  private paintGoals(c: CanvasRenderingContext2D, game: Game): void {
    c.setLineDash([0.28, 0.2]);
    for (const z of game.zones.values()) {
      if (z.hidden || z.on) continue;
      c.fillStyle = 'rgba(255, 214, 110, 0.1)';
      c.fillRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
      c.strokeStyle = N.rimGoal;
      c.lineWidth = 0.07;
      c.strokeRect(z.x - z.w / 2, z.y - z.h / 2, z.w, z.h);
    }
    for (const w of game.level.win) if (w.type === 'above' || w.type === 'below') line(c, [0, w.y], [BOARD_W, w.y], N.rimGoal, 0.07);
    c.setLineDash([]);
  }

  private outline(c: CanvasRenderingContext2D, game: Game, piece: PieceInstance, goal: boolean): void {
    const { body } = piece;
    const def = game.snow?.asItIs(body) ?? game.ice?.asItIs(body) ?? piece.def;
    if (def.shape.kind === 'star' || def.inkDrop) return;
    const fox = game.yard?.foxes.find((f) => f.body === body);
    const p = game.pose(piece, this.pose);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.a);
    if (fox) foxPath(c, fox);
    else if (isAnimal(def.shape)) polygons(c, outlineOf(game, piece));
    else if (def.shape.kind === 'mill') sailsPath(c, piece);
    else if (isHub(def)) hubPath(c, def);
    else if (def.sling) polygons(c, slingParts(def).fork);
    else if (def.mole) polygons(c, moundParts(def));
    else if (def.cannon) polygons(c, [cannonOutline(def)]);
    else if (def.geyser) polygons(c, coneParts(def));
    else if (def.snips) polygons(c, [handleOutline(def)]);
    else if (def.scarecrow) polygons(c, [scarecrowOutline(def)]);
    else if (def.jelly) jellyPath(c, game.jellies?.of(body)?.def ?? def, game.jellies?.of(body));
    else if (!airshipOutline(c, def)) piecePath(c, def);
    if (isOneway(def)) onewayMarks(c, def);
    c.strokeStyle = goal ? N.rimGoal : N.rim;
    c.lineWidth = goal ? 0.075 : 0.055;
    c.stroke();
    if (fox || def.sling || def.bees || def.bell || def.mole || def.cannon || def.geyser || isAnimal(def.shape) || def.shape.kind === 'mill') {
      // They are made of parts, and only the outer edge is wanted: put the dark back inside.
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      c.fill();
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = N.dark;
      c.fill();
    }
    if (def.hangs) outlineBow(c, def);
    if (def.bell) paintNightSign(c, def, p.a);
    c.restore();
  }

  private paintEyes(c: CanvasRenderingContext2D, game: Game): void {
    const eye = (at: Vec, r: number, color: string) => {
      const g = c.createRadialGradient(at[0], at[1], 0, at[0], at[1], r * 3);
      g.addColorStop(0, `rgba(${color}, 0.75)`);
      g.addColorStop(1, `rgba(${color}, 0)`);
      disc(c, at[0], at[1], r * 3, g);
      disc(c, at[0], at[1], r, `rgb(${color})`);
      disc(c, at[0], at[1], r * 0.4, P.eye);
    };
    for (const piece of game.pieces) {
      if (!piece.body.isActive()) continue;
      const { shape, skin, metal, fire, planet, key, firefly, inkDrop } = piece.def;
      const p = game.pose(piece, this.pose);
      const fox = game.yard?.foxes.find((f) => f.body === piece.body);
      if (fox && shape.kind === 'fox') {
        // On a planet he stands at any angle.
        const [far, up, c1, s1] = [0.3 * shape.w * fox.dir, 0.1 * shape.w, Math.cos(p.a), Math.sin(p.a)];
        eye([p.x + far * c1 - up * s1, p.y + far * s1 + up * c1], 0.05 * shape.w, '255, 196, 60');
      }
      if (shape.kind !== 'ball' || metal || fire || planet || key || firefly || inkDrop || (skin && skin !== 'hen' && skin !== 'chick')) continue;
      const [c1, s1] = [Math.cos(p.a) * shape.r, Math.sin(p.a) * shape.r];
      eye([p.x + 0.22 * c1 - 0.3 * s1, p.y + 0.22 * s1 + 0.3 * c1], 0.17 * shape.r, '255, 252, 235');
    }
  }
}

function polygons(c: CanvasRenderingContext2D, all: Vec[][]): void {
  c.beginPath();
  for (const pts of all) {
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  }
}

const posed = ({ x, y }: Pose): Vec => [x, y];
const isFuse = (l: Light) => l.item === null && !l.pool;
/** Whether it stays as it is for the whole attempt. */
const isStill = (def: PieceDef) => Boolean(def.fixed) && !def.breaks && !def.snaps && !def.melts && !def.burns && !def.gate && !def.locked && !def.cage && !def.whirl && def.shape.kind !== 'mill' && def.shape.kind !== 'fox' && !isAnimal(def.shape);

function goalPieces({ win, lose = [], pieces }: LevelDef): Set<string> {
  const up = new Set(lose.map((c) => (c.type === 'toppled' ? c.a : '')));
  const tiles = pieces.filter((p) => p.skin === 'domino' && !up.has(p.id)).map((p) => p.id);
  const ids = (c: Cond): string[] =>
    c.type === 'not' ? ids(c.cond) : c.type === 'inZone' ? [c.a, c.zone.replace(/\.inside$/, '')] : c.type === 'touch' ? [c.a, c.b] : c.a === ROW ? tiles : [c.a];
  return new Set(win.flatMap(ids));
}

function circle(c: CanvasRenderingContext2D, { at, reach }: Light, color: string): void {
  c.beginPath();
  c.arc(at[0], at[1], reach, 0, TAU);
  c.strokeStyle = color;
  c.stroke();
}

function patch(c: CanvasRenderingContext2D, { at, reach }: Light, fill: CanvasGradient): void {
  c.beginPath();
  c.arc(at[0], at[1], reach, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

function line(c: CanvasRenderingContext2D, a: Vec, b: Vec, color: string, width: number): void {
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(...b);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function foxPath(c: CanvasRenderingContext2D, { def, dir }: Fox): void {
  c.beginPath();
  if (def.shape.kind === 'fox') for (const part of foxParts(def.shape.w, dir)) trace(c, part);
}

function sailsPath(c: CanvasRenderingContext2D, { body }: PieceInstance): void {
  c.beginPath();
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    const { m_vertices: v } = f.getShape() as unknown as { m_vertices?: Array<{ x: number; y: number }> };
    if (v) trace(c, v.map(({ x, y }) => [x, y]));
  }
}

/** The same mesh as by day would be lost in the dark, so out of bounds is a slanting one here. */
function paintNightWire(c: CanvasRenderingContext2D, { x, y, w, h }: Rect): void {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.beginPath();
  for (let d = -h; d < w; d += 0.42) {
    c.moveTo(x + d, y);
    c.lineTo(x + d + h, y + h);
    c.moveTo(x + d + h, y);
    c.lineTo(x + d, y + h);
  }
  c.strokeStyle = N.wire;
  c.lineWidth = 0.025;
  c.stroke();
  c.restore();
  c.strokeStyle = N.rim;
  c.lineWidth = 0.06;
  c.strokeRect(x, y, w, h);
}
