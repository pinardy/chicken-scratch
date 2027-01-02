import { Vec2 } from 'planck';
import type { Body } from 'planck';
import { BOARD_W, type LevelDef } from '../../game/types';
import { Attempt } from '../../game/undo';
import { ChainScore } from './score';

/** It is over once everything has been still for this long (s)... */
const STILL = 0.8;
/** ...or nothing new has happened for this long, as mills and foxes never rest, or after this long whatever happens. */
const QUIET = 7;
const LONGEST = 60;
/** How a bird that has met the fox or a fire leaves the ground (m/s), and at most how often (steps). */
const FRIGHT = 7;
const HOPS = 30;

/**
 * One go at the chain reaction booth: one line, and then watching. There is nothing to win or lose, so `level.free` is set
 * and birds only get a fright. As with any Attempt, the same line does exactly the same again.
 */
export class ChainGame extends Attempt {
  readonly score: ChainScore;
  /** It is over, and the board stands still. */
  done = false;

  private lastNews = 0;
  private readonly hopped = new Map<Body, number>();

  constructor(level: LevelDef) {
    super(level);
    this.score = new ChainScore(this);
  }

  /** One line is all there is. */
  override beginStroke(p: [number, number]): boolean {
    return this.drawn.length === 0 && super.beginStroke(p);
  }

  override step(): void {
    if (this.done || this.waiting || this.status !== 'running') return;
    const before = this.score.hits.length;
    super.step();
    this.score.step();
    this.eat(before);
    this.carryOn();
    if (this.score.hits.length > before || this.fires?.busy) this.lastNews = this.time;
    if (this.settledFor >= STILL || this.time - this.lastNews >= QUIET || this.time >= LONGEST) this.finish();
  }

  private finish(): void {
    this.done = true;
    this.waiting = true;
  }

  /** Corn that has been eaten is gone. */
  private eat(from: number): void {
    for (const { verb, what } of this.score.hits.slice(from)) {
      const i = verb === 'eaten' ? this.pieces.findIndex((p) => p.def === what) : -1;
      if (i >= 0) this.world.destroyBody(this.pieces.splice(i, 1)[0].body);
    }
  }

  /** Neither a broken egg nor the fox nor a fire is the end of it here. */
  private carryOn(): void {
    this.eggs?.carryOn();
    const { yard } = this;
    const met = yard?.caught && this.pieces.find((p) => p.def === yard.caught)?.body;
    if (yard) yard.caught = null;
    const singed = this.fires?.carryOn();
    if (met) this.hopUp(met);
    if (singed && this.hopUp(singed)) this.fires!.singe(singed);
  }

  /** Off she goes, away from the nearer wall. */
  private hopUp(bird: Body): boolean {
    if (!bird.isDynamic() || this.steps - (this.hopped.get(bird) ?? -Infinity) < HOPS) return false;
    this.hopped.set(bird, this.steps);
    const v = bird.getLinearVelocity();
    bird.setLinearVelocity(new Vec2(v.x + (bird.getPosition().x < BOARD_W / 2 ? 2 : -2), Math.max(v.y, FRIGHT)));
    bird.setAwake(true);
    return true;
  }
}

/** Whether the board stays as it is until the line lands: nothing on it may go off by itself. Returns what does, and when. */
export function restless(level: LevelDef, seconds = 12): string[] {
  const game = new ChainGame(level);
  game.status = 'running';
  const strays = new Map<string, string>();
  for (let i = 0; i < seconds * 60; i++) {
    game.step();
    // A fox may only get there after a while.
    game.done = game.waiting = false;
    for (const { def, body } of game.pieces) {
      if (def.shape.kind === 'mill' || !body.isDynamic()) continue;
      const { x, y } = body.getPosition();
      const turned = Math.abs(body.getAngle() - ((def.angle ?? 0) * Math.PI) / 180);
      if (Math.hypot(x - def.x, y - def.y) > 0.045 || (def.shape.kind !== 'ball' && turned > 0.045)) if (!strays.has(def.id)) strays.set(def.id, `${def.id} after ${game.time.toFixed(1)} s`);
    }
  }
  return [...strays.values(), ...game.score.hits.map((h) => `${h.what.id} ${h.verb}`)];
}
