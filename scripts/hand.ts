import { STAMP_IDS, readStamp, stampLine } from '../src/game/stamps';
import type { ScriptedShape } from '../src/game/solutions/shapes';
import type { LevelDef, Vec } from '../src/game/types';

const JITTER = 0.06;
/** Seconds that a rub-out or a cut may come too early or too late. */
const TIMING = 0.3;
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
