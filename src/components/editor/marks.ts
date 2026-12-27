import { goesBothWays } from '../../editor/burrowLinks';
import { nameOf } from '../../editor/catalog';
import type { Handle } from '../../editor/handles';
import { itemAt, type Guides, type Sel } from '../../editor/ops';
import { boundsOf, localBox, toBoard } from '../../editor/shapes';
import { boxOf } from '../../editor/sketchLines';
import { walkRound } from '../../game/planets';
import { COLORS, P, strokeMark, toWorldSpace, type View } from '../../game/render/theme';
import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from '../../game/types';

/** The editor's own marks, on a canvas over the picture: outline, knobs, guide lines, numbers. */
export interface Marks {
  level: LevelDef;
  sel: Sel | null;
  handles: Handle[];
  guides: Guides;
  /** Number the pieces that share a name, so that a goal can say which one it means. */
  names: boolean;
}

export function paintMarks(canvas: HTMLCanvasElement, view: View, { level, sel, handles, guides, names }: Marks): void {
  if (canvas.width !== view.width || canvas.height !== view.height) {
    canvas.width = view.width;
    canvas.height = view.height;
  }
  const ctx = canvas.getContext('2d')!;
  /** One screen pixel, in canvas pixels. */
  const u = view.width / Math.max(1, canvas.clientWidth);
  const px = ([x, y]: Vec): Vec => [x * view.scale, (BOARD_H - y) * view.scale];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, view.width, view.height);
  toWorldSpace(ctx, view);

  // "Lose if" lines are the author's business: the player never sees them.
  (level.lose ?? []).forEach((c) => {
    if (!('y' in c)) return;
    ctx.setLineDash([0.1, 0.18]);
    line(ctx, [0, c.y], [BOARD_W, c.y]);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.06;
    ctx.stroke();
    ctx.setLineDash([]);
  });
  for (const p of level.pieces) {
    if (p.patrol) paintWalk(ctx, p, walkRound(level.pieces, p)?.planet);
    if (p.drops) paintErrand(ctx, p, p.drops);
  }
  paintTunnels(ctx, level, sel);

  const item = itemAt(level, sel);
  if (item) {
    ctx.beginPath();
    if (item.type === 'line') {
      ctx.rect(-0.2, item.y - 0.22, BOARD_W + 0.4, 0.44);
      ctx.fillStyle = 'rgba(240, 194, 79, 0.4)';
      ctx.fill();
    } else if (item.type === 'piece') {
      outline(ctx, { ...item.def, angle: walkRound(level.pieces, item.def)?.angle ?? item.def.angle });
      if (item.def.spring) paintBounce(ctx, item.def);
      if (item.def.lamp) paintReach(ctx, item.def, item.def.lamp);
    } else if (item.type === 'sketch') {
      const { x0, y0, x1, y1 } = boxOf(item.line);
      ctx.rect(x0 - 2 * AIR, y0 - 2 * AIR, x1 - x0 + 4 * AIR, y1 - y0 + 4 * AIR);
    } else {
      const { x, y, w, h } = item.rect;
      ctx.rect(x, y, w, h);
    }
    ctx.setLineDash([0.2, 0.14]);
    strokeMark(ctx, 0.045, 'ink');
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = COLORS.goal;
  ctx.lineWidth = 0.035;
  if (guides.x !== undefined) {
    line(ctx, [guides.x, 0], [guides.x, BOARD_H]);
    ctx.stroke();
  }
  if (guides.y !== undefined) {
    line(ctx, [0, guides.y], [BOARD_W, guides.y]);
    ctx.stroke();
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const tag = (text: string, at: Vec) => {
    const [x, y] = px(at);
    ctx.font = `700 ${12 * u}px ${getComputedStyle(canvas).fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.max(18 * u, ctx.measureText(text).width + 10 * u);
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 9 * u, w, 18 * u, 9 * u);
    ctx.fillStyle = P.cream;
    ctx.fill();
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();
    ctx.fillStyle = P.eye;
    ctx.fillText(text, x, y + u);
  };
  if (names) {
    for (const p of level.pieces) {
      const n = /\d+$/.exec(nameOf(level, p))?.[0];
      if (n) tag(n, [p.x, p.y]);
    }
    if ((level.zones?.length ?? 0) > 1) level.zones!.forEach((z, i) => tag(`zone ${i + 1}`, [z.x, z.y]));
  }
  (level.lose ?? []).forEach((c) => 'y' in c && tag('too low', [1, Math.max(0.3, c.y)]));

  const turned = item?.type === 'piece' ? -((item.def.angle ?? 0) * Math.PI) / 180 : 0;
  for (const h of handles) paintKnob(ctx, h, px(h.at), u, turned);
}

function line(ctx: CanvasRenderingContext2D, a: Vec, b: Vec): void {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
}

/** A little air all round, so that the dashes don't lie on the edge of the piece. */
const AIR = 0.09;

function outline(ctx: CanvasRenderingContext2D, def: PieceDef): void {
  const s = def.shape;
  if (s.kind === 'ball' || s.kind === 'star' || s.kind === 'mill') {
    ctx.arc(def.x, def.y, s.r + AIR, 0, Math.PI * 2);
    return;
  }
  const b = localBox(s);
  const corners: Vec[] = [
    [b.x0 - AIR, b.y0 - AIR],
    [b.x1 + AIR, b.y0 - AIR],
    [b.x1 + AIR, b.y1 + AIR],
    [b.x0 - AIR, b.y1 + AIR],
  ];
  corners.map((c) => toBoard(def, c)).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** How far its light goes. */
function paintReach(ctx: CanvasRenderingContext2D, { x, y }: PieceDef, reach: number): void {
  ctx.moveTo(x + reach, y);
  ctx.arc(x, y, reach, 0, Math.PI * 2);
}

/** How high the first bounce goes. */
function paintBounce(ctx: CanvasRenderingContext2D, def: PieceDef): void {
  const b = localBox(def.shape);
  const top = b.y1 + def.spring!;
  for (const [p, q] of [
    [[0, b.y1], [0, top]],
    [[-0.7, top], [0.7, top]],
  ] as Array<[Vec, Vec]>) {
    ctx.moveTo(...toBoard(def, p));
    ctx.lineTo(...toBoard(def, q));
  }
}

/** The fox's beat, along his feet. On a planet it goes all the way round. */
function paintWalk(ctx: CanvasRenderingContext2D, def: PieceDef, round?: PieceDef): void {
  const y = boundsOf(def).y0 + 0.12;
  const { to } = def.patrol!;
  const dir = to < def.x ? -1 : 1;
  if (round?.shape.kind === 'ball') {
    const r = round.shape.r + 0.12;
    const start = Math.atan2(def.y - round.y, def.x - round.x);
    ctx.save();
    ctx.translate(round.x, round.y);
    ctx.rotate(start);
    ctx.setLineDash([0.16, 0.14]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, -dir * (Math.PI * 2 - 0.5), dir > 0);
    strokeMark(ctx, 0.05);
    ctx.setLineDash([]);
    ctx.rotate(dir * 0.5);
    ctx.beginPath();
    ctx.moveTo(r + 0.16, dir * 0.2);
    ctx.lineTo(r, 0);
    ctx.lineTo(r - 0.16, dir * 0.2);
    strokeMark(ctx, 0.05);
    ctx.restore();
    return;
  }
  ctx.setLineDash([0.16, 0.14]);
  line(ctx, [def.x, y], [to, y]);
  strokeMark(ctx, 0.05);
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(to - dir * 0.2, y + 0.16);
  ctx.lineTo(to, y);
  ctx.lineTo(to - dir * 0.2, y - 0.16);
  strokeMark(ctx, 0.05);
}

/** From the crow to the ring where he lets go of things. */
function paintErrand(ctx: CanvasRenderingContext2D, { x, y }: PieceDef, drops: Vec): void {
  const d = Math.hypot(drops[0] - x, drops[1] - y);
  if (d < 1.2) return;
  const at = (far: number): Vec => [x + ((drops[0] - x) * far) / d, y + ((drops[1] - y) * far) / d];
  ctx.setLineDash([0.16, 0.14]);
  line(ctx, at(0.6), at(d - 0.42));
  strokeMark(ctx, 0.05);
  ctx.setLineDash([]);
}

/** Which burrow leads to which: from the one face to the other, with a head where things come out. */
function paintTunnels(ctx: CanvasRenderingContext2D, level: LevelDef, sel: Sel | null): void {
  const face = (p: PieceDef, out: number) => toBoard(p, [0, localBox(p.shape).y1 + out]);
  level.pieces.forEach((p, i) => {
    const j = level.pieces.findIndex((q) => q.burrow && q.id === p.burrow?.to);
    if (j < 0) return;
    const both = goesBothWays(level, p.id);
    // One line for the two of them.
    if (both && j < i) return;
    const q = level.pieces[j];
    const [a, b] = [face(p, 0.15), face(q, 0.15)];
    // It leaves and arrives square to the faces, like whatever goes through.
    const bend = Math.min(2.2, 0.6 + Math.hypot(a[0] - b[0], a[1] - b[1]) * 0.25);
    const [c, d] = [face(p, bend), face(q, bend)];
    const width = p.id === sel || q.id === sel ? 0.08 : 0.05;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.bezierCurveTo(...c, ...d, ...b);
    ctx.setLineDash([0.2, 0.16]);
    strokeMark(ctx, width);
    ctx.setLineDash([]);
    for (const [end, on] of both ? [[a, p], [b, q]] as const : [[b, q]] as const) {
      const tilt = ((on.angle ?? 0) * Math.PI) / 180;
      ctx.save();
      ctx.translate(...end);
      ctx.rotate(tilt);
      ctx.beginPath();
      // Out of the hole.
      ctx.moveTo(-0.18, 0.14);
      ctx.lineTo(0, 0.38);
      ctx.lineTo(0.18, 0.14);
      ctx.restore();
      strokeMark(ctx, width);
    }
  });
}

const KNOB_R = 11;

function paintKnob(ctx: CanvasRenderingContext2D, { knob, side }: Handle, [x, y]: Vec, u: number, turned: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(u, u);
  ctx.beginPath();
  ctx.arc(1.5, 1.5, KNOB_R, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(43, 26, 18, 0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, KNOB_R, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.mark;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = P.eye;
  ctx.stroke();
  ctx.beginPath();
  if (knob === 'turn') {
    ctx.arc(0, 0, 5, -2.4, 1.6);
    ctx.moveTo(3.2, 7.4);
    ctx.lineTo(-0.3, 5);
    ctx.lineTo(2.8, 2);
  } else if (knob === 'to' || knob === 'star' || knob.startsWith('dot')) {
    // Four ways: it can go anywhere.
    for (let i = 0; i < 4; i++) {
      ctx.moveTo(0, 0);
      ctx.lineTo(6.5, 0);
      ctx.moveTo(4, -2.5);
      ctx.lineTo(6.5, 0);
      ctx.lineTo(4, 2.5);
      ctx.rotate(Math.PI / 2);
    }
  } else {
    // A two-headed arrow along the way it can be dragged.
    const along: Record<string, number> = { h: Math.PI / 2, spring: Math.PI / 2, top: Math.PI / 2, tall: Math.PI / 2, drop: Math.PI / 2, low: -Math.PI / 4, high: -Math.PI / 4 };
    ctx.rotate(turned + (along[knob] ?? 0) * (side || 1));
    ctx.moveTo(-6, 0);
    ctx.lineTo(6, 0);
    for (const d of [-1, 1]) {
      ctx.moveTo(d * 3, -3);
      ctx.lineTo(d * 6, 0);
      ctx.lineTo(d * 3, 3);
    }
  }
  ctx.stroke();
  ctx.restore();
}
