import type { InkChoice, PenId } from './types';

/**
 * What each pen is: how wide its line, how big its dot, what its ink costs. What the engine does about them is in pens.ts.
 * Nothing here needs the physics engine, so the link format and the editor can ask too.
 *
 * The rules, so that a player can plan around them:
 *  - The thin pen draws a line half as wide as the usual one, the thick pen one twice as wide. That is all the difference there
 *    is in the drawing: any solid ink can be drawn with any pen.
 *  - Ink is weight, so a metre of thin line weighs half a metre of the usual, and a metre of thick line two. Where ink is
 *    limited it costs the same way: the thick pen drinks the pot twice as fast, the thin one makes it last twice as long.
 *  - A tap makes a small dot with the thin pen and a big one with the thick, half and twice as heavy as the usual dot.
 *  - The pen needs room for its whole width. A thick line stops earlier at a wall, and doesn't go where a thin one does.
 *  - Rope and elastic are cord, and always as thick as ever. Clay is rolled out by hand, and always as thick as well. So are the ready-made shapes of a stamp level, and a wheel on a hub.
 */

/** Every pen there is, in the order they are offered in. Saved runs know a pen by its place here, so new ones go at the end. */
export const PEN_IDS: readonly PenId[] = ['normal', 'thin', 'thick'];

/** What each is called. */
export const PEN_NAMES: Record<PenId, string> = { normal: 'Pen', thin: 'Thin pen', thick: 'Thick pen' };

/** Short enough for a button. */
export const PEN_SHORT: Record<PenId, string> = { normal: 'Pen', thin: 'Thin', thick: 'Thick' };
/** What each does, in a line. */
export const PEN_BLURBS: Record<PenId, string> = {
  normal: 'The usual line.',
  thin: 'Half as wide and half as heavy, for half the ink. Snaps under a hard knock.',
  thick: 'Twice as wide and twice as heavy, for twice the ink. Needs more room.',
};

/** How wide each draws (m). The normal one is STROKE_W in stroke.ts. */
export const PEN_W: Record<PenId, number> = { normal: 0.16, thin: 0.08, thick: 0.32 };
/** And how big a dot a tap makes: the radius (m). Half and twice the area of the usual one, near enough. */
export const PEN_DOT: Record<PenId, number> = { normal: 0.13, thin: 0.09, thick: 0.185 };

/** Anything drawn, or a pen by itself. */
type Drawn = { pen?: PenId } | PenId | undefined;
const penOf = (d: Drawn): PenId => (typeof d === 'string' ? d : (d?.pen ?? 'normal'));

/** Half the width of a line drawn with this pen, or of that shape. */
export const halfOf = (d: Drawn): number => PEN_W[penOf(d)] / 2;
export const widthOf = (d: Drawn): number => PEN_W[penOf(d)];
/** The radius of its dot. */
export const dotOf = (d: Drawn): number => PEN_DOT[penOf(d)];
/** How much wider, or narrower, than the usual line: what a metre of it weighs and costs in metres of that. */
export const inkRate = (d: Drawn): number => PEN_W[penOf(d)] / PEN_W.normal;
/** What its dot costs, in metres of the usual line: the length that weighs the same. */
export const dotInk = (d: Drawn): number => (Math.PI * PEN_DOT[penOf(d)] ** 2) / PEN_W.normal;

/** The pen a shape in this ink is drawn with when that one is picked. Cord is cord. */
export const penFor = (ink: InkChoice, pen: PenId): PenId => (ink === 'rope' || ink === 'elastic' || ink === 'clay' ? 'normal' : pen);

/** What a screen reader is told about the pens of a level. */
export function describePens(pens: readonly PenId[]): string {
  const thin = pens.includes('thin') ? ' A thin line is half as wide and half as heavy, and snaps in two under a hard knock.' : '';
  const thick = pens.includes('thick') ? ' A thick line is twice as wide and twice as heavy, and needs more room.' : '';
  return `${thin}${thick}`.trim();
}
