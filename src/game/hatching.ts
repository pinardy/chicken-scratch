import type { Body, CircleShape } from 'planck';
import type { Game, PieceInstance } from './engine';
import { isHen } from './followers';
import type { PieceDef } from './types';

/**
 * Eggs that hatch. The engine calls `after` following every physics step; levels with nothing that `hatches` never
 * create a Hatching at all.
 *
 * The rules, so that a player can plan around them:
 *  - An egg gets warm as long as any of it is within GLOW metres of something that is alight, or of the top of its flames: a
 *    campfire, a coal, burning hay, a line that burns, a rocket. The ring around a fire is just that (render/hatching.ts). How many
 *    there are makes no difference, and nor does what is in between. In the flames themselves it is lost, like any egg.
 *  - A hen who is right up against it keeps it as warm as a fire does.
 *  - Under water nothing gets warm.
 *  - Warmth adds up, and it never cools down again. After `hatches` seconds of it, all told, it hatches.
 *  - Out comes a chick, a little smaller, right there and just as fast, that follows the hen from then on (see followers.ts). It
 *    goes by the name of the egg. It can't break any more, but now the fox wants it.
 *  - An egg that breaks before that is lost, as ever.
 */

export const GLOW = 1;
/** As near as this (m) a hen is right up against it. */
const SNUG = 0.05;
/** A chick is as wide as its egg was, and that is a bit less than it was tall. */
const CHICK = 0.87;
/** How fast it walks (m/s). */
export const TODDLE = 1.2;
/** There is a peck to be heard from inside this often (s). */
const PECK = 0.7;
/** How long the shell can be seen flying apart (s). */
export const SHELL_TIME = 0.9;

export interface Clutch {
  /** The egg as the level has it. */
  def: PieceDef;
  piece: PieceInstance;
  body: Body;
  /** How long it has been warm (s), and how long it takes. */
  warmed: number;
  needs: number;
  /** What is keeping it warm right now. */
  by: 'fire' | 'hen' | null;
  /** Where the egg was when it hatched, how it lay, how big it was, and `Hatching.time` then. */
  shell: { x: number; y: number; a: number; r: number; at: number } | null;
}

export class Hatching {
  readonly eggs: Clutch[] = [];
  /** Whether to show how far it is warm around a fire. The editor's sheet of pieces has both on it, and no use for that. */
  ring = true;
  /** Seconds of simulation, which runs on after the attempt is over. */
  time = 0;
  /** How often each of these has happened, for the sounds. */
  readonly count = { pecks: 0, hatched: 0 };

  constructor(private readonly game: Game) {
    for (const piece of game.pieces) {
      const { def, body } = piece;
      if (hatches(def)) this.eggs.push({ def, piece, body, warmed: 0, needs: def.hatches!, by: null, shell: null });
    }
  }

  /** The egg this body is or was, if it is one that hatches. */
  clutchOf(body: Body): Clutch | undefined {
    return this.eggs.find((e) => e.body === body);
  }

  /** Has it hatched? */
  isOut(body: Body): boolean {
    return Boolean(this.clutchOf(body)?.shell);
  }

  /** An egg that is still whole, and still shut. */
  waits({ body, shell }: Clutch): boolean {
    return !shell && body.isActive() && !this.game.eggs?.isBroken(body);
  }

  /** True while one is getting warm, so the board has not settled yet. */
  get busy(): boolean {
    return this.eggs.some((e) => e.by !== null);
  }

  /** True while there are bits of shell in the air. */
  get bursting(): boolean {
    return this.eggs.some((e) => e.shell && this.time - e.shell.at < SHELL_TIME);
  }

  /** For a free play board that takes over from another. What has hatched there is a chick here from the start. */
  adopt(old: Hatching, twin: (body: Body) => Body | undefined, heir: (body: Body) => Body | undefined): void {
    this.time = old.time;
    Object.assign(this.count, old.count);
    for (const e of this.eggs) {
      const was = old.eggs.find((o) => (twin(o.body) ?? heir(o.body)) === e.body);
      if (was) Object.assign(e, { warmed: Math.min(was.warmed, e.needs), by: was.by });
    }
  }

  after(dt: number, running: boolean): void {
    this.time += dt;
    for (const e of this.eggs) {
      e.by = running && this.waits(e) ? this.warmth(e.body) : null;
      if (!e.by) continue;
      const before = e.warmed;
      e.warmed += dt;
      if (Math.floor(e.warmed / PECK) > Math.floor(before / PECK)) this.count.pecks++;
      if (e.warmed >= e.needs - 1e-9) this.hatch(e);
    }
  }

  private warmth(body: Body): Clutch['by'] {
    const { fires, rockets, geysers, pond, pieces } = this.game;
    if (pond?.isWet(body)) return null;
    if (fires?.warms(body, GLOW) || rockets?.warms(body, GLOW) || geysers?.wets(body)) return 'fire';
    const { x, y } = body.getPosition();
    const cosy = pieces.some((p) => {
      if (!isHen(p.def) || !p.body.isActive()) return false;
      const at = p.body.getPosition();
      return Math.hypot(at.x - x, at.y - y) < radiusOf(p.body) + radiusOf(body) + SNUG;
    });
    return cosy ? 'hen' : null;
  }

  /** From here on it is a chick, for everything on the board. */
  private hatch(e: Clutch): void {
    const { game } = this;
    const { body, piece } = e;
    const shape = body.getFixtureList()!.getShape() as CircleShape;
    const { x, y } = body.getPosition();
    const was = shape.m_radius;
    const r = was * CHICK;
    e.shell = { x, y, a: body.getAngle(), r: was, at: this.time };
    e.by = null;
    this.count.hatched++;

    const chick: PieceDef = { ...piece.def, shape: { kind: 'ball', r }, skin: 'chick', follows: TODDLE };
    delete chick.hatches;
    delete chick.fragile;
    piece.def = chick;
    shape.m_radius = r;
    // It stands up straight as it is. Where it is tied or stuck goes by the angle of the body, which is never seen on a chick that walks.
    body.setFixedRotation(true);
    body.resetMassData();
    if (body.isDynamic()) body.setAwake(true);
    for (let c = body.getContactList(); c; c = c.next ?? null) c.other?.setAwake(true);

    game.pond?.resize(body, r);
    game.burrows?.resized(body);
    game.mud?.resized(body);
    game.ropes?.shrink(body, [CHICK, CHICK]);
    game.eggs?.hatched(body);
    game.fires?.hatched(chick, body);
    game.flood?.hatched(body);
    game.yard?.hatched(chick, body);
    game.belts?.hatched(body);
    game.followers?.hatched(chick, body);
  }
}

/** Birds are balls, and some of them grow. */
const radiusOf = (body: Body): number => body.getFixtureList()!.getShape().getRadius();

/** An egg with a chick in it that wants to get out. */
export const hatches = (def: PieceDef): boolean => Boolean(def.hatches) && def.shape.kind === 'ball' && def.skin === 'egg' && !def.metal && !def.fixed;

const secs = (v: number) => `${Number(v.toFixed(1))} ${v === 1 ? 'second' : 'seconds'}`;

/** What a screen reader is told about them. */
export function describeHatching({ eggs }: Hatching): string {
  const all = [...new Set(eggs.map((e) => e.needs))];
  const time = all.length === 1 ? secs(all[0]) : `${secs(Math.min(...all))} to ${secs(Math.max(...all))}`;
  return `${eggs.length === 1 ? 'There is an egg that hatches' : `There are ${eggs.length} eggs that hatch`} after ${time} close to a fire, within ${GLOW} metre of it, or right next to a hen. Touching the fire is too close. The chick that comes out follows the hen.`;
}
