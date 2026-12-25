import { ClimbGame, SLOPE } from '../src/fair/climb/climbGame';
import { BOARD_W, type Vec } from '../src/game/types';

/** Plays the endless climb by watching where she is going to come down, as a player does. */
export interface Skill {
  /** Seconds from her taking off to the start of a line, and from there to its end. */
  react: number;
  draw: number;
  /** How far off the mark a line can be, in metres, and how far off its slope (as a share of a full one). */
  miss: number;
  tilt: number;
  width: number;
}

export const SHARP: Skill = { react: 0.25, draw: 0.2, miss: 0, tilt: 0, width: 1.5 };
export const GOOD: Skill = { react: 0.4, draw: 0.3, miss: 0.25, tilt: 0.1, width: 1.5 };
export const FRESH: Skill = { react: 0.75, draw: 0.45, miss: 0.6, tilt: 0.22, width: 1.9 };

const G = 8;

export class Bot {
  private hopped = -1;
  private due = Infinity;
  private line: { points: Vec[]; from: number } | null = null;
  /** The height of the last line, to notice when she has missed it. */
  private counted: number | null = null;
  private seed: number;

  constructor(
    readonly game: ClimbGame,
    private readonly skill: Skill,
    seed = 1,
  ) {
    this.seed = seed * 7919 + 13;
  }

  /** From -1 to 1. */
  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed / 2147483647) * 2 - 1;
  }

  /** Before each step of the game. */
  think(): void {
    const { game, skill } = this;
    const { hops, springs } = game.count;
    if (hops + springs !== this.hopped) {
      this.hopped = hops + springs;
      this.counted = null;
      this.due = game.steps + Math.round(skill.react * 60);
    }
    if (this.line) {
      const { points, from } = this.line;
      const t = Math.min(1, (game.steps - from) / Math.max(1, skill.draw * 60));
      game.extendStroke([points[0][0] + (points[1][0] - points[0][0]) * t, points[0][1] + (points[1][1] - points[0][1]) * t]);
      if (t < 1) return;
      game.endStroke();
      this.counted = Math.min(points[0][1], points[1][1]);
      this.line = null;
      return;
    }
    if (this.counted !== null && game.hen.body.getPosition().y < this.counted - 0.2 && game.hen.body.getLinearVelocity().y < 0) {
      this.counted = null;
      this.due = game.steps + Math.round(skill.react * 30);
    }
    if (game.steps < this.due || game.stroke) return;
    const { x, y } = game.hen.body.getPosition();
    const v = game.hen.body.getLinearVelocity();
    const apex = y + (v.y > 0 ? (v.y * v.y) / (2 * G) : 0);
    // As high as she can still get on top of by the time it is there.
    for (let down = 0.75; down < 3.6; down += 0.25) {
      const at = Math.min(apex - down, game.low + 12.5);
      const time = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * G * (y - 0.53 - at)))) / G;
      if (time < skill.draw + 0.05) continue;
      let px = x + v.x * time;
      // Off the walls.
      if (px < 0.45) px = 0.45 + (0.45 - px) * 0.8;
      if (px > BOARD_W - 0.45) px = BOARD_W - 0.45 - (px - BOARD_W + 0.45) * 0.8;
      const goal = this.routeAt(at + 2.4);
      const nx = Math.min(0.5, Math.max(-0.5, ((goal - px) / 1.35 - 0.3 * v.x) / SLOPE + skill.tilt * this.rnd()));
      const ny = Math.sqrt(1 - nx * nx);
      const mid = px + skill.miss * this.rnd();
      const half = skill.width / 2;
      const a: Vec = [mid - ny * half, at + nx * half];
      const b: Vec = [mid + ny * half, at - nx * half];
      if (!game.beginStroke(a)) continue;
      this.line = { points: [a, b], from: game.steps };
      this.due = Infinity;
      return;
    }
  }

  private routeAt(y: number): number {
    const stops = this.game.stretches.flatMap((s) => s.route);
    return (stops.find((p) => p[1] >= y) ?? stops[stops.length - 1])[0];
  }
}

export function climb(seed: number, skill: Skill, seconds: number, each?: (game: ClimbGame) => void): ClimbGame {
  const game = new ClimbGame(seed);
  const bot = new Bot(game, skill, seed);
  for (let i = 0; i < seconds * 60 && game.status === 'running'; i++) {
    bot.think();
    game.step();
    each?.(game);
  }
  return game;
}
