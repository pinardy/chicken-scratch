import { STAMP_IDS, readStamp, stampLine } from '../src/game/stamps';
import type { ScriptedShape } from '../src/game/solutions/shapes';
import type { LevelDef, Vec } from '../src/game/types';

const JITTER = 0.06;
/** Seconds that a rub-out or a cut may come too early or too late. */
const TIMING = 0.3;
/** Seconds that a hop may come too early or too late: less, as it is a tap at something the player watches. One that starts the level is on time. */
const HOP_TIMING = 0.1;
/** And a lever, which may have to be tapped while something rolls: half a second from the earliest to the latest. */
const FLIP_TIMING = 0.25;
/** Degrees that a ready-made shape may be turned too far. The buttons turn it by 15. */
const TURNING = 5;
/** Degrees that the board may be tipped less far. */
const SHY = 2;

/** The same numbers every time, from 0 up to 1. */
export function dice(seed: number): () => number {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** A script as a hand would play it: a few centimetres and a moment off. See robust.ts. */
export function shaken(level: LevelDef, solution: ScriptedShape[], rnd: () => number): ScriptedShape[] {
  const dx = (rnd() - 0.5) * 2 * JITTER;
  const dy = (rnd() - 0.5) * 2 * JITTER;
  const nudge = ([x, y]: Vec): Vec => [x + dx + (rnd() - 0.5) * 0.03, y + dy + (rnd() - 0.5) * 0.03];
  const script = solution.map((s) => ({
    ...s,
    points: turned(s.points.map(nudge), level.stamps && (rnd() - 0.5) * 2 * TURNING),
    pins: s.pins?.map(nudge),
    ...(s.cut && { at: s.at ? Math.max(0, s.at + (rnd() - 0.5) * 2 * TIMING) : 0, cut: { from: nudge(s.cut.from), to: nudge(s.cut.to) } }),
    ...(s.whistle && { whistle: nudge(s.whistle) }),
    ...(s.place && { place: nudge(s.place) }),
    // A line each. Whoever wants the moment shaken as well does it as the cut above does.
    ...(s.hop && { at: s.at ? Math.max(0, s.at + (rnd() - 0.5) * 2 * HOP_TIMING) : 0, hop: nudge(s.hop) }),
    ...(s.swap && { swap: { a: nudge(s.swap.a), b: nudge(s.swap.b) } }),
    ...(s.frost && { frost: nudge(s.frost) }),
    ...(s.scare && { scare: nudge(s.scare) }),
    ...(s.rewind && { at: Math.max(0, s.at + (rnd() - 0.5) * 2 * TIMING), rewind: nudge(s.rewind) }),
    ...(s.gust && { gust: { at: nudge(s.gust.at), to: nudge(s.gust.to) } }),
    ...(s.clone && { clone: nudge(s.clone) }),
    ...(s.flip && { at: s.at ? Math.max(0, s.at + (rnd() - 0.5) * 2 * FLIP_TIMING) : 0, flip: nudge(s.flip) }),
    pull: s.pull && { ...s.pull, to: nudge(s.pull.to) },
    ...(s.tip !== undefined && { at: s.at ? Math.max(0, s.at + (rnd() - 0.5) * 2 * TIMING) : 0, tip: s.tip - Math.sign(s.tip) * rnd() * SHY }),
    rub: s.rub === undefined ? undefined : Math.max(0, s.rub + (rnd() - 0.5) * 2 * TIMING),
  }));
  // One that came late doesn't come after what was to follow it.
  if (level.tilt) for (let i = script.length - 1; i > 0; i--) script[i - 1].at = Math.min(script[i - 1].at, script[i].at);
  return script;
}

function turned(points: Vec[], by?: number): Vec[] {
  const pose = by === undefined ? null : readStamp(points, STAMP_IDS);
  return pose ? stampLine({ ...pose, turn: pose.turn + by! }) : points;
}
