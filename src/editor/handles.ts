import { BOARD_H, BOARD_W, type LevelDef, type PieceDef, type Vec } from '../game/types';
import { kindOf } from './catalog';
import { NUM } from './limits';
import { topOf } from '../game/lifts';
import { ringOf } from '../game/planets';
import { BEAM_END, PAN_T } from '../game/scales';
import { RIM, itemAt, keepOnBoard, patch, resize, setPiece, setRect, setTop, shift, type Sel } from './ops';
import { fitScale } from './scales';
import { boundsOf, distanceTo, localBox, toBoard, toLocal } from './shapes';
import { FEW, movePoint, offLine, setSketch } from './sketchLines';

/** The knobs around whatever is selected, and what dragging each of them does. */
type Knob = 'w' | 'h' | 'size' | 'turn' | 'reach' | 'spring' | 'walk' | 'low' | 'high' | 'to' | 'top' | 'tall' | 'arm' | 'drop' | 'star' | `dot${number}`;

export interface Handle {
  knob: Knob;
  at: Vec;
  /** Which side of the piece it sits on, for the ones that can sit on either. */
  side: 1 | -1;
}

/** Pixels between a piece and its knobs, so that they don't hide it. */
const AWAY = 20;
/** Knobs keep this many pixels from the edge of the board. */
const EDGE = 13;

const KNOBS: Record<ReturnType<typeof kindOf>, Knob[]> = {
  hen: ['size'],
  chick: ['size'],
  egg: ['size'],
  corn: ['size'],
  basket: ['w', 'h', 'turn'],
  hay: ['w', 'h', 'turn'],
  shelf: ['w', 'h', 'turn'],
  slope: ['w', 'h', 'turn'],
  plank: ['w', 'turn'],
  seesaw: ['w', 'turn'],
  fan: ['h', 'reach', 'turn'],
  trampoline: ['w', 'spring', 'turn'],
  fox: ['size', 'walk'],
  magnet: ['w', 'h', 'reach', 'turn'],
  bucket: ['w', 'h', 'turn'],
  weight: ['w', 'h', 'turn'],
  cannonball: ['size'],
  crate: ['w', 'h', 'turn'],
  button: ['w', 'turn'],
  gate: ['to', 'w', 'h', 'turn'],
  burrow: ['w', 'turn'],
  belt: ['w', 'turn'],
  mill: ['size', 'turn'],
  fire: ['w', 'turn'],
  sling: ['turn'],
  snips: ['w', 'turn'],
  snowball: ['size'],
  cart: ['w', 'h', 'turn'],
  lantern: ['reach', 'turn'],
  lift: ['top', 'w'],
  rocket: ['h', 'turn'],
  pane: ['w', 'h', 'turn'],
  thin: ['w', 'turn'],
  iceblock: ['w', 'h', 'turn'],
  goat: ['size'],
  crow: ['to', 'size'],
  battery: ['w', 'h', 'turn'],
  bulb: ['reach', 'turn'],
  rod: ['h', 'turn'],
  mushroom: ['w', 'h', 'turn'],
  oneway: ['w', 'turn'],
  turnstile: ['size', 'turn'],
  hatcher: ['size'],
  hive: ['size'],
  mole: ['w', 'turn'],
  pig: ['size'],
  vine: ['w', 'turn'],
  can: ['size', 'turn'],
  hub: ['size'],
  geyser: ['w', 'spring', 'turn'],
  kernel: ['size'],
  dog: ['size'],
  sheep: ['size'],
  bell: ['size'],
  scale: ['tall', 'arm', 'drop'],
  spotlight: ['w', 'h', 'turn'],
  bud: ['w', 'h', 'turn'],
  tractor: ['size', 'turn'],
  sleeper: ['size'],
  wand: ['w', 'h', 'turn'],
  dyer: ['w', 'h', 'turn'],
  domino: ['w', 'h', 'turn'],
  cannon: ['w', 'h', 'turn'],
  planet: ['size', 'reach'],
  cable: ['to', 'h'],
  gondola: ['w', 'h', 'turn'],
  airship: ['w', 'h', 'turn'],
  whirl: ['to', 'w', 'h'],
  silo: ['w', 'h', 'turn'],
  key: ['w', 'h', 'turn'],
  door: ['w', 'h', 'turn'],
  cage: ['w', 'h', 'turn'],
  firefly: ['size'],
  bloom: ['w', 'h', 'turn'],
  jelly: ['w', 'h', 'turn'],
  walker: ['size'],
  bellows: ['w', 'h', 'reach', 'turn'],
  inkdrop: ['size'],
  rooster: ['size'],

  scarecrow: [],

  lever: ['turn'],

  yoked: ['size'],
};

/** `scale` is screen pixels per metre: knobs keep their distance in pixels whatever the size of the board. */
export function handlesFor(level: LevelDef, sel: Sel | null, scale: number): Handle[] {
  const item = itemAt(level, sel);
  if (!item || item.type === 'line') return [];
  const edge = EDGE / scale;
  const inside = ([x, y]: Vec) => x >= edge && x <= BOARD_W - edge && y >= edge - 0.3 && y <= BOARD_H - edge;
  const pull = ([x, y]: Vec): Vec => [
    Math.min(BOARD_W - edge, Math.max(edge, x)),
    Math.min(BOARD_H - edge, Math.max(edge - 0.3, y)),
  ];
  if (item.type === 'sketch') return item.line.points.length > FEW ? [] : item.line.points.map((p, i): Handle => ({ knob: `dot${i}`, at: pull(p), side: 1 }));
  if (item.type !== 'piece') {
    const { x, y, w, h } = item.rect;
    return [
      ...(item.type === 'place' && level.placing!.star ? [{ knob: 'star', at: pull(level.placing!.star), side: 1 } as const] : []),
      { knob: 'low', at: pull([x, y]), side: -1 },
      { knob: 'high', at: pull([x + w, y + h]), side: 1 },
    ];
  }

  const { def } = item;
  const out: Handle[] = [];
  const gap = AWAY / scale;
  const b = localBox(def.shape);
  const midX = (b.x0 + b.x1) / 2;
  const midY = (b.y0 + b.y1) / 2;
  const right: Vec = [b.x1 + gap, midY];
  const left: Vec = [b.x0 - gap, midY];
  const top: Vec = [midX, b.y1 + gap];
  const bottom: Vec = [midX, b.y0 - gap];
  const roomy = (at: Vec) => out.every((h) => Math.hypot(h.at[0] - at[0], h.at[1] - at[1]) > 1.6 * gap);
  /** Take the first place that is on the board and not on top of another knob. */
  const put = (knob: Knob, spots: Array<[Vec, 1 | -1]>) => {
    const all = spots.map(([p, side]) => ({ at: toBoard(def, p), side }));
    const spot = all.find((s) => inside(s.at) && roomy(s.at)) ?? all.find((s) => roomy(pull(s.at))) ?? all[0];
    out.push({ knob, at: pull(spot.at), side: spot.side });
  };

  // A coal is round, and a campfire isn't. Keys can be either.
  for (const knob of (def.fire || def.key) && def.shape.kind === 'ball' ? (['size'] as const) : KNOBS[kindOf(def)]) {
    switch (knob) {
      case 'size':
      case 'w':
        put(knob, [[right, 1], [left, -1]]);
        break;
      case 'h':
        put(knob, [[top, 1], [bottom, -1]]);
        break;
      case 'turn':
        put(knob, [[left, -1], [right, 1], [bottom, -1], [top, 1], [[b.x0 - gap, b.y1 + gap], -1], [[b.x1 + gap, b.y1 + gap], 1]]);
        break;
      case 'reach': {
        if (def.bellows) {
          // From the nozzle, on whichever side that is.
          const side = def.bellows.left ? -1 : 1;
          let far = b.x1 + def.bellows.reach;
          while (far > b.x1 + 1 && !inside(toBoard(def, [side * far, 0]))) far -= 0.1;
          put(knob, [[[side * far, 0], side]]);
          break;
        }
        // The end of the wind may be off the board. The knob waits at the edge. A magnet reaches from its middle, and so do light and a planet.
        let far = def.lamp ?? def.bulb ?? def.magnet?.reach ?? (def.planet && ringOf(def)) ?? b.x1 + def.wind!.reach;
        while (far > b.x1 + 1 && !inside(toBoard(def, [far, 0]))) far -= 0.1;
        put(knob, [[[far, 0], 1]]);
        break;
      }
      case 'spring':
        out.push({ knob, at: pull(toBoard(def, [0, b.y1 + (def.geyser?.high ?? def.spring!)])), side: 1 });
        break;
      case 'walk':
        if (def.patrol) out.push({ knob, at: pull([def.patrol.to, def.y]), side: 1 });
        break;
      case 'to':
        out.push({ knob, at: pull(def.drops ?? def.cable?.to ?? (def.whirl && [def.whirl.to, def.y]) ?? def.gate!.to), side: 1 });
        break;
      case 'top':
        out.push({ knob, at: pull([def.x, topOf(def)]), side: 1 });
        break;
      // A pair of scales: on top of its post, at the end of its beam and under a pan.
      case 'tall':
        put(knob, [[top, 1]]);
        break;
      case 'arm': {
        const far = def.scale!.arm + BEAM_END + gap;
        put(knob, [[[far, b.y1], 1], [[-far, b.y1], -1]]);
        break;
      }
      case 'drop': {
        const { arm, drop } = def.scale!;
        put(knob, [[[-arm, b.y1 - drop - PAN_T - gap], 1], [[arm, b.y1 - drop - PAN_T - gap], 1]]);
      }
    }
  }
  return out;
}

const nearest = (v: number, step: number) => Math.round(v / step) * step;

/** Where a turned piece likes to stop: every 15 degrees, with single degrees in between. */
export function snapAngle(deg: number): number {
  const a = ((((deg + 180) % 360) + 360) % 360) - 180;
  const notch = nearest(a, 15);
  const snapped = Math.abs(a - notch) < 2.5 ? notch : Math.round(a);
  // Upside down has one name, the same one the validator uses.
  return snapped === -180 ? 180 : snapped;
}

/** The level with one knob dragged so that it is under p. `from` is the level when the drag began. */
export function dragHandle(from: LevelDef, sel: Sel, { knob, at, side }: Handle, p: Vec): LevelDef {
  const item = itemAt(from, sel);
  if (!item || item.type === 'line') return from;
  if (item.type === 'sketch') return setSketch(from, item.i, movePoint(item.line, Number(knob.slice(3)), [nearest(p[0], 0.05), nearest(p[1], 0.05)]));
  if (knob === 'star') return { ...from, placing: { ...from.placing!, star: [within(p[0], BOARD_W), within(p[1], BOARD_H)] } };
  if (item.type !== 'piece') {
    const { x, y, w, h } = item.rect;
    const dx = nearest(p[0] - at[0], 0.05);
    const dy = nearest(p[1] - at[1], 0.05);
    const least = NUM.area.min;
    if (knob === 'low') {
      const nx = Math.min(x + w - least, Math.max(0, x + dx));
      const ny = Math.min(y + h - least, Math.max(0, y + dy));
      return setRect(from, item, { x: nx, y: ny, w: x + w - nx, h: y + h - ny });
    }
    const w2 = Math.min(BOARD_W - x, Math.max(least, w + dx));
    const h2 = Math.min(BOARD_H - y, Math.max(least, h + dy));
    return setRect(from, item, { x, y, w: w2, h: h2 });
  }

  const { def } = item;
  const b = localBox(def.shape);
  const start = toLocal(def, at);
  const now = toLocal(def, p);
  // A beam on a pivot grows at both ends, so each end only has half the way to go.
  const grow = def.pivot ? 2 : 1;
  const set = (change: (q: PieceDef) => PieceDef) => setPiece(from, sel, change);
  switch (knob) {
    case 'w':
      return set((q) => resize(q, { w: nearest(b.x1 - b.x0 + side * grow * (now[0] - start[0]), 0.05) }, { x: side, y: 1 }));
    case 'h':
      return set((q) => resize(q, { h: nearest(b.y1 - b.y0 + side * (now[1] - start[1]), 0.05) }, { x: 1, y: side }));
    case 'size': {
      const out = Math.hypot(p[0] - def.x, p[1] - def.y) - Math.hypot(at[0] - def.x, at[1] - def.y);
      return set((q) => {
        const n = resize(q, { w: nearest(b.x1 - b.x0 + 2 * out, 0.05) });
        const [x, y] = keepOnBoard(n, n.x, n.y);
        return shift(n, x, y);
      });
    }
    case 'turn': {
      const angle = (v: Vec) => (Math.atan2(v[1] - def.y, v[0] - def.x) * 180) / Math.PI;
      return set((q) => turn(q, (def.angle ?? 0) + angle(p) - angle(at)));
    }
    case 'reach':
      if (def.lamp) return set((q) => ({ ...q, lamp: Math.min(NUM.lamp.max, Math.max(NUM.lamp.min, nearest(Math.hypot(...now), 0.1))) }));
      if (def.bulb) return set((q) => ({ ...q, bulb: Math.min(NUM.bulb.max, Math.max(NUM.bulb.min, nearest(Math.hypot(...now), 0.1))) }));
      if (def.magnet) return set((q) => ({ ...q, magnet: { ...q.magnet!, reach: Math.max(NUM.magnetReach.min, nearest(Math.hypot(...now), 0.1)) } }));
      if (def.planet) return set((q) => ({ ...q, planet: { ...q.planet!, reach: Math.min(NUM.planetReach.max, Math.max(NUM.planetReach.min, nearest(Math.hypot(...now), 0.1))) } }));
      if (def.bellows) return set((q) => ({ ...q, bellows: { ...q.bellows!, reach: Math.min(NUM.bellowsReach.max, Math.max(NUM.bellowsReach.min, nearest(side * now[0] - b.x1, 0.1))) } }));
      return set((q) => ({ ...q, wind: { ...q.wind!, reach: Math.max(NUM.reach.min, nearest(now[0] - b.x1, 0.1)) } }));
    case 'spring':
      if (def.geyser) return set((q) => ({ ...q, geyser: { ...q.geyser!, high: Math.min(NUM.geyserHigh.max, Math.max(NUM.geyserHigh.min, nearest(now[1] - b.y1, 0.1))) } }));
      return set((q) => ({ ...q, spring: Math.max(NUM.spring.min, nearest(now[1] - b.y1, 0.1)) }));
    case 'walk':
      return set((q) => {
        const half = (b.x1 - b.x0) / 2;
        return { ...q, patrol: { ...q.patrol!, to: Math.min(BOARD_W - half, Math.max(half, nearest(p[0], 0.05))) } };
      });
    case 'to':
      if (def.drops) return set((q) => ({ ...q, drops: [within(p[0], BOARD_W), within(p[1], BOARD_H)] }));
      if (def.cable) return set((q) => ({ ...q, cable: { to: [within(p[0], BOARD_W), within(p[1], BOARD_H)] } }));
      if (def.whirl) {
        const half = (b.x1 - b.x0) / 2;
        return set((q) => ({ ...q, whirl: { ...q.whirl!, to: Math.min(BOARD_W - half, Math.max(half, nearest(p[0], 0.05))) } }));
      }
      return set((q) => ({ ...q, gate: { to: slideTo(q, p) } }));
    case 'top':
      return set((q) => setTop(q, nearest(topOf(def) + p[1] - at[1], 0.05)));
    case 'tall':
      return set((q) => fitScale(resize(q, { h: nearest(b.y1 - b.y0 + now[1] - start[1], 0.05) })));
    case 'arm':
      return set((q) => fitScale({ ...q, scale: { ...q.scale!, arm: nearest(def.scale!.arm + side * (now[0] - start[0]), 0.1) } }));
    case 'drop':
      return set((q) => fitScale({ ...q, scale: { ...q.scale!, drop: nearest(def.scale!.drop - (now[1] - start[1]), 0.1) } }));
    default:
      return from;
  }
}

const within = (v: number, most: number) => Math.min(most - RIM, Math.max(RIM, nearest(v, 0.05)));

/** Where a gate dragged to p goes. Most slide straight up or along, so it is drawn to those. */
function slideTo({ x, y }: PieceDef, p: Vec): Vec {
  const line = (v: number, own: number, most: number) =>
    Math.abs(v - own) < 0.16 ? own : Math.min(most, Math.max(0, nearest(v, 0.05)));
  return [line(p[0], x, BOARD_W), line(p[1], y, BOARD_H)];
}

function turn(p: PieceDef, deg: number): PieceDef {
  return patch(p, { angle: snapAngle(deg) || undefined });
}

// -------------------------------------------------------------------- picking

/** Which knob a press at p is meant for. `slop` is how far off it may be, in metres. */
export function knobAt(level: LevelDef, sel: Sel | null, handles: Handle[], p: Vec, slop: number): Handle | null {
  let best: Handle | null = null;
  let near = slop;
  for (const h of handles) {
    const d = Math.hypot(h.at[0] - p[0], h.at[1] - p[1]);
    if (d <= near) [best, near] = [h, d];
  }
  if (!best) return null;
  // On a small piece the knobs are within a fingertip of its middle. A press on the piece itself moves it.
  const item = itemAt(level, sel);
  if (item?.type === 'piece' && distanceTo(item.def, p) === 0 && Math.hypot(item.def.x - p[0], item.def.y - p[1]) < near) return null;
  return best;
}

/**
 * What a press at p could be meant for, best guess first. Pieces come before lines, and lines before the
 * areas behind them; among pieces it is the closest, then the smallest.
 */
export function pick(level: LevelDef, p: Vec, slop: number): Sel[] {
  const pieces = level.pieces
    .map((def) => {
      const b = boundsOf(def);
      return { id: def.id, d: distanceTo(def, p), size: (b.x1 - b.x0) * (b.y1 - b.y0) };
    })
    .filter((x) => x.d <= slop)
    .sort((a, b) => a.d - b.d || a.size - b.size)
    .map((x) => x.id);
  const lines = (['win', 'lose'] as const).flatMap((list) =>
    (level[list] ?? []).flatMap((c, i) => ('y' in c && Math.abs(c.y - p[1]) <= slop ? [`${list}:${i}`] : [])),
  );
  const areas = [
    ...(level.zones ?? []).map((_, i) => `zone:${i}`),
    ...(level.water ?? []).map((_, i) => `pond:${i}`),
    ...(level.mud ?? []).map((_, i) => `mud:${i}`),
    ...(level.upside ?? []).map((_, i) => `flip:${i}`),
    ...(level.placing ? ['place:0'] : []),
    ...(level.noDraw ?? []).map((_, i) => `wire:${i}`),
  ].filter((sel) => {
    const item = itemAt(level, sel);
    if (!item || !('rect' in item)) return false;
    const { x, y, w, h } = item.rect;
    return p[0] >= x && p[0] <= x + w && p[1] >= y && p[1] <= y + h;
  });
  const drawn = (level.sketch ?? []).flatMap((line, i) => (offLine(line, p) <= slop ? [`sketch:${i}`] : []));
  return [...pieces, ...drawn, ...lines, ...areas];
}
