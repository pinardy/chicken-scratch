import { Vec2 } from 'planck';
import type { Belt } from './belts';
import type { Game, PieceInstance } from './engine';
import type { Gate } from './gates';
import type { Tackle } from './lifts';
import type { Part } from './parts';
import type { PieceDef, Vec } from './types';

/**
 * Levers (pieces with `lever`): the player flips one with a tap, and everything it is tied to changes over at once.
 *
 * The rules, so that a player can plan around them:
 *  - A gate goes to its other end, and back with the next flip. It waits for what is in its way, as it does for a button. Where a
 *    button or power opens it as well, a flip makes that the other way round.
 *  - A belt turns round. Fans, magnets, mills, motors and silos stop, or start if they stood still (`lever.off`), and a pair of lifts is held where
 *    it is, or let go. What needs power as well needs both.
 *  - One lever for several things is the heart of it: one goes up as the other comes down. Two levers for one thing cancel each other.
 *  - Only the player flips a lever. To everything on the board it is a post that is nailed down.
 *  - It can be done before the first shape, and starts nothing. A gate is at its other end at once then, unless somebody stands on it or
 *    is in its way: that one moves with the first shape.
 */

/** What stands still, or stands still no longer, with a lever. These can also be standing still to begin with. */
export const canStop = (p: PieceDef): boolean => Boolean(p.wind || p.magnet || p.turn || p.hub?.turn || p.silo || p.lift?.to);

/** What a lever can move. The validator, the editor's list of choices and a new lever all go by this. */
export const canLever = (p: PieceDef): boolean => Boolean(p.gate || p.belt) || canStop(p);

/** How long the handle takes to go over (s), which is only to be looked at. */
export const SWING_TIME = 0.16;
/** What was switched on or off keeps the board from settling for this long (s), so that the news gets round. */
const STIR = 0.1;
/** A lever is meant by a place this near to it (m). */
const NEAR = 0.5;

/** Something a lever is tied to. */
export interface Tie {
  piece: PieceInstance;
  gate?: Gate;
  belt?: Belt;
  tackle?: Tackle;
  /** All the rest: on or off. */
  machine?: { off?: boolean };
}

export interface Lever {
  piece: PieceInstance;
  /** Its place among the level's levers, which says what sign it has. */
  sign: number;
  ties: Tie[];
  /** Flipped an odd number of times. */
  over: boolean;
  /** For the painter: where the handle is, 0 as it was to begin with and 1 over. */
  swung: number;
}

export class Levers implements Part {
  /** How many flips are left, all levers together. Infinity without `flips`. */
  left: number;
  readonly levers: Lever[] = [];
  /** For the painter only: the lever that the key would flip, where there is more than one and the player has been choosing. */
  chosen: Lever | null = null;
  readonly count = { leverFlips: 0 };

  private time = 0;
  private stirredAt = -Infinity;

  constructor(
    private readonly game: Game,
    total: number,
  ) {
    this.left = total;
    for (const piece of game.pieces) {
      if (!piece.def.lever) continue;
      const ties = [...new Set(piece.def.lever.to)].flatMap((id) => {
        const to = game.pieces.find((p) => p.def.id === id);
        return to && canLever(to.def) ? [this.tie(to)] : [];
      });
      this.levers.push({ piece, sign: this.levers.length, ties, over: false, swung: 0 });
    }
    for (const { piece } of this.ties()) for (const m of game.magnets?.magnets ?? []) if (m.body === piece.body) m.levered = true;
    this.pass();
    game.yard?.look();
  }

  private tie(piece: PieceInstance): Tie {
    const { yard, magnets, mills, gears, silos, gates, belts, lifts } = this.game;
    const mine = <T extends { body: PieceInstance['body'] }>(all: readonly T[] | undefined) => all?.find((x) => x.body === piece.body);
    return {
      piece,
      gate: mine(gates?.gates),
      belt: mine(belts?.belts),
      tackle: lifts?.tackleOf(piece.body),
      machine: mine(yard?.winds) ?? mine(magnets?.magnets) ?? mine(mills?.mills) ?? mine(gears?.hubs) ?? mine(silos?.silos),
    };
  }

  *ties(): Generator<Tie> {
    for (const l of this.levers) yield* l.ties;
  }

  /** The lever at this place, or the nearest no further than `reach` metres from it. */
  near([x, y]: Vec, reach: number): PieceInstance | null {
    let best: PieceInstance | null = null;
    let least = reach;
    for (const { piece: p } of this.levers) {
      if (p.def.shape.kind !== 'box') continue;
      const at = p.body.getLocalPoint(new Vec2(x, y));
      const far = Math.hypot(Math.max(0, Math.abs(at.x) - p.def.shape.w / 2), Math.max(0, Math.abs(at.y) - p.def.shape.h / 2));
      if (far > least) continue;
      [best, least] = [p, far];
    }
    return best;
  }

  /** Whether what is tied to levers is other than it would be without them: two for the same thing cancel each other. */
  private isOver(piece: PieceInstance): boolean {
    let over = false;
    for (const l of this.levers) {
      if (!l.ties.some((t) => t.piece === piece)) continue;
      if (l.over !== Boolean(l.piece.def.lever!.off?.includes(piece.def.id))) over = !over;
    }
    return over;
  }

  /** Whether a lever has this switched off, for what needs power as well (circuits.ts). */
  stops(body: PieceInstance['body']): boolean {
    for (const t of this.ties()) if (t.machine && t.piece.body === body) return this.isOver(t.piece);
    return false;
  }

  /** Is this on, or for a gate or a belt, changed over? For the painter and for what is said of it. */
  isOn(tie: Tie): boolean {
    return tie.gate ? tie.gate.open : tie.belt ? this.isOver(tie.piece) : tie.tackle ? !tie.tackle.braked : !tie.machine?.off;
  }

  /** Flip the lever at this place. False if there is none there, or none are left. */
  flip(at: Vec): boolean {
    const piece = this.left > 0 ? this.near(at, NEAR) : null;
    const lever = this.levers.find((l) => l.piece === piece);
    if (!lever) return false;
    this.left--;
    this.count.leverFlips++;
    lever.over = !lever.over;
    this.stirredAt = this.time;
    this.pass();
    if (this.game.status === 'ready') this.settle(lever);
    return true;
  }

  /** Tell everything that is tied to a lever how it stands now. */
  private pass(): void {
    const { circuits, magnets } = this.game;
    for (const { piece, gate, belt, tackle, machine } of this.ties()) {
      const over = this.isOver(piece);
      if (gate) gate.flipped = over;
      else if (belt) belt.flipped = over;
      else if (tackle) {
        if (Boolean(tackle.braked) === over) continue;
        tackle.braked = over;
        for (const { body } of tackle.lifts) body.setAwake(true);
      } else if (machine) {
        const off = over || Boolean(piece.def.wired && !circuits?.isLive(piece.body));
        if (Boolean(machine.off) === off) continue;
        machine.off = off;
        if (piece.def.magnet) magnets!.stir();
      }
    }
  }

  /** Before anything moves there is nothing to wait for: show at once how it will be. */
  private settle(lever: Lever): void {
    const { gates, belts, yard, circuits, paint } = this.game;
    lever.swung = lever.over ? 1 : 0;
    for (const { piece, gate } of lever.ties) if (gate) gates!.jump(gate, piece);
    belts?.settle();
    circuits?.look();
    yard?.look();
    paint?.look();
  }

  before(_dt: number, _running: boolean): void {}

  after(dt: number, _running: boolean): void {
    this.time += dt;
    for (const l of this.levers) {
      const to = l.over ? 1 : 0;
      if (l.swung !== to) l.swung = to ? Math.min(1, l.swung + dt / SWING_TIME) : Math.max(0, l.swung - dt / SWING_TIME);
    }
  }

  get busy(): boolean {
    return this.time - this.stirredAt < STIR;
  }

  get lost(): null {
    return null;
  }

  /** A handle on its way. */
  get stirring(): boolean {
    return this.game.status !== 'ready' && this.levers.some((l) => l.swung !== (l.over ? 1 : 0));
  }

  get notch(): string {
    return `${this.count.leverFlips} ${this.left} ${this.chosen?.sign ?? ''}`;
  }
}

/** What one of these is called, and what a flip does to it. */
function saying({ piece: { def } }: Tie): [one: string, more: string] {
  const kinds: Array<[unknown, string, string]> = [
    [def.gate, 'a gate', 'gates'],
    [def.belt, 'a conveyor belt', 'conveyor belts'],
    [def.wind, 'a fan', 'fans'],
    [def.magnet, 'a magnet', 'magnets'],
    [def.turn, 'a windmill', 'windmills'],
    [def.hub, 'a motor', 'motors'],
    [def.silo, 'a silo', 'silos'],
  ];
  const [, one, more] = kinds.find(([is]) => is) ?? [0, 'a pair of lifts', 'pairs of lifts'];
  return [one, more];
}

/** What these are, all told: "two gates and a fan". */
function listed(ties: readonly Tie[]): string {
  const counts = new Map<string, { n: number; more: string }>();
  for (const t of ties) {
    const [one, more] = saying(t);
    counts.set(one, { n: (counts.get(one)?.n ?? 0) + 1, more });
  }
  const all = [...counts].map(([one, { n, more }]) => (n === 1 ? one : `${n} ${more}`));
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : (all[0] ?? 'nothing');
}

/** What a screen reader is told about them. */
export function describeLevers({ levers }: Levers): string {
  const what = levers.length === 1 ? `There is a lever for ${listed(levers[0].ties)}.` : `There are ${levers.length} levers: ${levers.map((l, i) => `number ${i + 1} for ${listed(l.ties)}`).join(', ')}.`;
  return `${what} A flip makes each of them change over: gates go to their other end, belts turn round, and what runs stops or starts.`;
}

/** And after a flip: how things stand now. */
export function readLever(levers: Levers, piece: PieceInstance): string {
  const lever = levers.levers.find((l) => l.piece === piece);
  if (!lever) return '';
  const now = lever.ties.map((t) => {
    const name = saying(t)[0].replace(/^an? /, 'the ');
    if (t.gate) return `${name} ${t.gate.flipped ? 'goes to its other end' : 'goes back'}`;
    if (t.belt) return `${name} runs the ${t.belt.flipped ? 'other way' : 'way it did'}`;
    if (t.tackle) return t.tackle.braked ? 'the lifts are held' : 'the lifts are free';
    return `${name} ${t.machine?.off ? 'stops' : 'starts'}`;
  });
  return now.length ? `${now.join(', ').replace(/^./, (c) => c.toUpperCase())}.` : 'Nothing is tied to it.';
}
