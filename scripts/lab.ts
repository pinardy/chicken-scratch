/**
 * Level lab: replay the scripted solution for one or all levels and print what happened.
 *   npx tsx scripts/lab.ts            -> summary for every level
 *   npx tsx scripts/lab.ts catch      -> summary plus a position trace for one level
 */
import { LEVELS } from '../src/game/levels';
import { replay } from '../tests/replay';
import { SOLUTIONS } from '../tests/solutions';

const only = process.argv[2];
const SECONDS = 20;

for (const level of LEVELS) {
  if (only && level.id !== only) continue;
  const script = SOLUTIONS[level.id] ?? [];
  const trace: string[] = [];
  const { game: g, drawable } = replay(level, script, SECONDS, (g, i) => {
    if (!only || i % 20 !== 0) return;
    const parts = g.pieces
      .filter((p) => !p.def.fixed && p.def.shape.kind !== 'star')
      .map((p) => {
        const c = p.body.getWorldCenter();
        return `${p.def.id}(${c.x.toFixed(2)},${c.y.toFixed(2)},${((p.body.getAngle() * 180) / Math.PI).toFixed(0)}°)`;
      });
    const d = g.drawn.map((s) => {
      const c = s.body.getWorldCenter();
      return `d(${c.x.toFixed(2)},${c.y.toFixed(2)},${((s.body.getAngle() * 180) / Math.PI).toFixed(0)}°)`;
    });
    trace.push(`t=${g.time.toFixed(2)} held=${g.held.toFixed(2)} ${parts.join(' ')} ${d.join(' ')}`);
  });
  if (only) console.log(trace.join('\n'));
  const mass = g.drawn.reduce((m, s) => m + s.body.getMass(), 0);
  console.log(
    `${level.id.padEnd(16)} ${g.status.padEnd(8)} t=${g.time.toFixed(2).padStart(5)} drawOk=${drawable} ink=${mass.toFixed(2)}kg`,
  );
}
