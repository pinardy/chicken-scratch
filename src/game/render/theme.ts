import type { DrawnShape } from '../engine';
import type { FogLook } from '../fog';
import type { Mark } from '../marks';
import type { HeldStamp } from './stamp';
import { BOARD_H, BOARD_W, type InkChoice, type InkId, type Vec } from '../types';

/** Extra strip drawn under y = 0 so the floor reads as a solid edge. */
export const FLOOR_BAND = 0.45;
/** Board aspect ratio (width / height) including the floor strip. */
export const BOARD_ASPECT = BOARD_W / (BOARD_H + FLOOR_BAND);
/** Beyond 2x the extra pixels cost fill-rate and memory without looking any sharper in motion. */
export const MAX_DPR = 2;

/** A full turn. */
export const TAU = Math.PI * 2;

export const COLORS = {
  mark: '#f0c24f',
  /** Drawn lines are cream with a dark edge, so they read against sky, hills and grass alike. */
  ink: '#fffaf0',
  inkEdge: '#3a2418',
  deny: '#e0432c',
  shadow: 'rgba(43, 26, 18, 0.2)',
  /** Goal markings are barn red on a cream halo: distinct from ink, and legible on sky and hills alike. */
  goal: '#b5392c',
  goalHalo: 'rgba(255, 250, 240, 0.9)',
};

/** How far the coloured centre of a drawn line is inset from its dark edge. The edge is the true collision width. */
export const INK_INSET = 0.055;

export interface InkLook {
  edge: string;
  fill: string;
  /** A broken highlight along the middle. Each ink has its own rhythm, so they differ by more than colour. */
  shine?: { color: string; width: number; dash: [number, number] };
}

const NORMAL_LOOK: InkLook = { edge: COLORS.inkEdge, fill: COLORS.ink };

/** Special inks: bubblegum pink with dots, pale ice with long glints, glossy violet with short ones. */
export const INK_LOOKS: Record<InkId, InkLook> = {
  bouncy: { edge: '#7d1f45', fill: '#f4719f', shine: { color: '#ffe3ec', width: 0.05, dash: [0, 0.2] } },
  ice: { edge: '#1d5a80', fill: '#a9e4fa', shine: { color: '#ffffff', width: 0.04, dash: [0.4, 0.16] } },
  balloon: { edge: '#3b1f66', fill: '#8f5bd0', shine: { color: '#eadcff', width: 0.045, dash: [0.12, 0.42] } },
  rope: { edge: '#6b4a22', fill: '#e0b56c', shine: { color: '#a87a3a', width: 0.05, dash: [0.05, 0.12] } },
  honey: { edge: '#7a4305', fill: '#f2a51f', shine: { color: '#ffe08a', width: 0.05, dash: [0.22, 0.3] } },
  vanish: { edge: '#1f5c50', fill: '#8fd6b8', shine: { color: '#1f5c50', width: 0.035, dash: [0, 0.3] } },
  copper: { edge: '#7a3d1c', fill: '#d88a4e', shine: { color: '#ffd9b0', width: 0.04, dash: [0.5, 0.12] } },
  elastic: { edge: '#5c6b12', fill: '#c9dc4a', shine: { color: '#f6ffc2', width: 0.045, dash: [0.08, 0.08] } },
  glider: { edge: '#33415c', fill: '#dfe6f2', shine: { color: '#7d93bf', width: 0.03, dash: [0.6, 0.06] } },
  // Split down the middle, so that every line looks like two.
  echo: { edge: '#4a2545', fill: '#eba9dc', shine: { color: '#4a2545', width: 0.035, dash: [1, 0] } },
  // The red of a horseshoe magnet, with bands of bare steel across it.
  magnet: { edge: '#5a1a14', fill: '#c8372a', shine: { color: '#dfe6ea', width: 0.085, dash: [0.1, 0.36] } },

  // Leaf green. Its bud and its leaves are painted on top (render/sprout.ts).
  sprout: { edge: '#2f5a1c', fill: '#7cc04f', shine: { color: '#e4f7c8', width: 0.04, dash: [0.14, 0.32] } },

  // Violet with a shimmer. Which two belong together is painted on top (render/portals.ts).
  portal: { edge: '#3a1f63', fill: '#8a55d6', shine: { color: '#e9d8ff', width: 0.05, dash: [0.05, 0.16] } },

  // Pale and dull, with fine cracks: that is when it is dry. What it looks like while it is soft is in render/clay.ts.
  clay: { edge: '#6b3620', fill: '#dba283', shine: { color: '#9c5a3a', width: 0.022, dash: [0.07, 0.19] } },

  // Machine blue with cream stripes. Its hub and its arrows are painted on top (render/motorInk.ts).
  motor: { edge: '#16364a', fill: '#3f86ad', shine: { color: '#fff3cf', width: 0.085, dash: [0.1, 0.2] } },
};

export function inkLook(ink: InkChoice = 'normal'): InkLook {
  return ink === 'normal' ? NORMAL_LOOK : INK_LOOKS[ink];
}

/** Piece colours, taken from the exploding-chickens palette: cream bird, barn-red comb, straw, table-brown wood. */
export const P = {
  cream: '#fff6e3',
  creamDeep: '#e9d9b8',
  creamEdge: '#96805a',
  barn: '#b5392c',
  straw: '#f0c24f',
  strawDeep: '#a87c16',
  eye: '#2b1a12',
  chick: '#f6cf5a',
  chickBelly: '#fbe39a',
  chickBeak: '#e8852b',
  wicker: '#bb7b3c',
  wickerDark: '#84501f',
  wickerRim: '#dba45e',
  wood: '#cf9558',
  woodEdge: '#8a5a2b',
  timber: '#5a3421',
  timberGrain: 'rgba(255, 246, 227, 0.14)',
  timberEdge: '#2b1a12',
  nail: '#d9c9a6',
  twine: '#8a5a2b',
};

/** Offset of the paper-cut-out shadow, in metres. */
export const SH: Vec = [0.07, -0.07];
/** Shapes held up before the player lets go hang further off the board. */
export const SH_HELD: Vec = [0.2, -0.2];

/** Add a closed outline to the current path. */
export function trace(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (pts.length) ctx.closePath();
}

export interface View {
  /** Device pixels per metre. */
  scale: number;
  /** Canvas backing-store size in device pixels. */
  width: number;
  height: number;
  /** What is at the top edge of the canvas, in metres above the floor. */
  top: number;
}

export interface Overlay {
  /** On a board that is taller than the screen: how far up the bottom of what is on screen is, in metres (see camera.ts). */
  low?: number;
  /** On levels where the board can be tipped: how far the whole board is turned on screen, in degrees clockwise. */
  lean?: number;
  /** Where the player last tried to start a line somewhere they can't, with a 0..1 fade. `across` if it was the reflection that couldn't. */
  deny?: { at: Vec; fade: number; across?: boolean };
  /** Seconds since the level opened; drives the "draw here" guide animation. */
  clock: number;
  /** On a dark level: only just dark, so that it can be worked on. For the editor. */
  dim?: boolean;
  /** Without the sky of day and night, which is on the backdrop then. For pictures. */
  bare?: boolean;
  /** What a hint points out: where to draw a shape, or with no points only where to put pins. Replaced, never changed. */
  hint?: Mark;
  /**
   * What a tap would rub out: `shape`, or without that whatever is within `reach` of the pointer. Replaced when that
   * becomes another shape.
   */
  rub?: { at: Vec; reach: number; shape?: DrawnShape };
  /** With the knife in hand: the swipe so far. Replaced, never changed. */
  slice?: { from: Vec; to: Vec };
  /** The whistle is in hand: show what it would work on. */
  whistling?: boolean;
  /** With a tool in hand: what the arrow keys have got to, wherever that is by now (see components/pickByKeys.ts). Replaced, never changed. */
  keyed?: () => { at: Vec; r: number } | null;
  /** The ready-made shape in hand, held over the board. Replaced, never changed. */
  stamp?: HeldStamp;
  /** The fog over the board, if there is any about (see fog.ts). Pictures of the board and the editor do without. */
  fog?: FogLook;
}

/** A canvas as wide as the board that shows `tall` metres of it. */
export function makeView(cssWidth: number, dpr: number, tall = BOARD_H): View {
  const width = Math.round(cssWidth * dpr);
  const scale = width / BOARD_W;
  return { scale, width, height: Math.round(scale * (tall + FLOOR_BAND)), top: tall };
}

export function toWorldSpace(ctx: CanvasRenderingContext2D, view: View): void {
  // Draw in metres with y pointing up.
  ctx.setTransform(view.scale, 0, 0, -view.scale, 0, view.top * view.scale);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

/**
 * Stroke the current path as a two-tone line that holds up on any part of the backdrop.
 * `goal` is for targets (red on a cream halo); `ink` previews a drawn line (cream with a dark edge).
 */
export function strokeMark(ctx: CanvasRenderingContext2D, width = 0.06, style: 'goal' | 'ink' = 'goal'): void {
  ctx.strokeStyle = style === 'goal' ? COLORS.goalHalo : COLORS.inkEdge;
  ctx.lineWidth = width + 0.07;
  ctx.stroke();
  ctx.strokeStyle = style === 'goal' ? COLORS.goal : COLORS.ink;
  ctx.lineWidth = width;
  ctx.stroke();
}
