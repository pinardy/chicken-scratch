import type { Body } from 'planck';
import type { Game } from './engine';
import { DEG } from './geometry';
import { isLit, lightsOf } from './lights';
import { bodiesOf } from './stroke';
import { DRAWN, type Cond } from './types';

/** Whether a win or lose condition is true on the board as it stands. */
export function holds(c: Cond, game: Game): boolean {
  // Where there are two of something (clones.ts), either will do.
  if (game.clones && c.type !== 'not') {
    for (const a of game.clones.namesOf(c.a)) if (holds({ ...c, a }, game)) return true;
    if (c.type === 'touch') for (const b of game.clones.namesOf(c.b)) if (holds({ ...c, b }, game)) return true;
  }
  switch (c.type) {
    case 'not':
      return !holds(c.cond, game);
    case 'touch': {
      const { ropes, honey } = game;
      const others = new Set(targets(c.b, game));
      // A flower that is shut touches nothing (daynight.ts).
      for (const o of others) if (game.daynight?.isShut(o)) others.delete(o);
      return targets(c.a, game).some((body) => {
        if (game.daynight?.isShut(body)) return false;
        for (let e = body.getContactList(); e; e = e.next ?? null) {
          // What is on its way through a one-way platform doesn't touch it, nor a bird the wheel of a tractor that turns in front of it.
          if (e.other && others.has(e.other) && e.contact.isTouching() && !game.portals?.isBeyond(e.contact) && !game.oneways?.isPassing(body, e.other) && !game.tractors?.passes(body, e.other) && !game.paint?.refuses(body, e.other) && !game.zip?.isPassing(body, e.other)) return true;
        }
        // Neither corn nor a vine can move, and the physics engine keeps no account of those.
        if (game.vines && [...others].some((o) => game.vines!.touches(body, o))) return true;
        // A knot counts as touching, whichever way round the two were named.
        if (ropes && [...others].some((o) => ropes.tied(body, o) || ropes.tied(o, body))) return true;
        return honey !== null && [...others].some((o) => honey.touches(body, o));
      });
    }
    case 'inZone': {
      const z = game.zones.get(c.zone);
      if (!z) throw new Error(`Level ${game.level.id}: unknown zone "${c.zone}"`);
      const frame = z.on ? game.body(z.on) : undefined;
      return targets(c.a, game).some((body) => {
        // A nest with a colour only counts what has it.
        if (game.paint?.refuses(frame, body)) return false;
        const w = body.getWorldCenter();
        const p = frame ? frame.getLocalPoint(w) : w;
        return Math.abs(p.x - z.x) <= z.w / 2 && Math.abs(p.y - z.y) <= z.h / 2;
      });
    }
    case 'above':
      return targets(c.a, game).some((b) => b.getWorldCenter().y > c.y);
    case 'below':
      return targets(c.a, game).some((b) => b.getWorldCenter().y < c.y);
    case 'tilted': {
      const [body] = targets(c.a, game);
      if (!body) return false;
      const a = body.getAngle() / DEG;
      const norm = ((((a + 180) % 360) + 360) % 360) - 180;
      return Math.abs(norm) >= c.min;
    }
    case 'broken': {
      const body = game.body(c.a);
      return Boolean(body && game.crates?.isBroken(body));
    }
    case 'burning': {
      const body = game.body(c.a);
      return Boolean(body && (game.fires?.isBurning(body) || game.rockets?.isBurning(body)));
    }
    case 'burnt': {
      const body = game.body(c.a);
      return Boolean(body && game.fires?.isBurnt(body));
    }
    case 'lit': {
      const lights = lightsOf(game);
      return targets(c.a, game).some((b) => isLit(lights, [b.getWorldCenter().x, b.getWorldCenter().y]));
    }
    case 'powered': {
      const body = game.body(c.a);
      return Boolean(body && game.circuits?.isLive(body));
    }
    case 'struck': {
      const body = game.body(c.a);
      return Boolean(body && game.storm?.wasStruck(body));
    }
    case 'hatched': {
      const body = game.body(c.a);
      return Boolean(body && game.hatching?.isOut(body));
    }
    case 'eaten': {
      const body = game.body(c.a);
      return Boolean(body && game.pigs?.isEaten(body));
    }
    case 'balanced': {
      const body = game.body(c.a);
      return Boolean(body && game.scales?.isBalanced(body));
    }
    case 'woken': {
      const body = game.body(c.a);
      return Boolean(body && game.hush?.isAwake(body));
    }
    case 'toppled':
      return Boolean(game.dominoes?.hasToppled(c.a));
    case 'dyed':
      return targets(c.a, game).some((b) => game.paint?.colourOf(b) === c.colour);
    case 'rung': {
      const body = game.body(c.a);
      return Boolean(body && game.bells?.hasRung(body));
    }
    case 'bloomed': {
      const body = game.body(c.a);
      return Boolean(body && game.beams?.hasBloomed(body));
    }
    case 'spinning': {
      const body = game.body(c.a);
      return Boolean(body && game.gears?.isSpinning(body));
    }
    case 'popped': {
      const body = game.body(c.a);
      return Boolean(body && game.popcorn?.isPopped(body));
    }
    case 'grown': {
      const body = game.body(c.a);
      return Boolean(body && game.vines?.isGrown(body));
    }
    case 'filled':
      return Boolean(game.silos?.isFilled(c.a, c.grains));
    case 'unlocked': {
      const body = game.body(c.a);
      return Boolean(body && game.keys?.isOpen(body));
    }
    case 'melted': {
      const body = game.body(c.a);
      return Boolean(body && game.ice?.isMelted(body));
    }
    case 'fled': {
      const body = game.body(c.a);
      return Boolean(body && game.yard?.hasFled(body));
    }
  }
}

/** The bodies a condition means by a name. */
function targets(name: string, game: Game): Body[] {
  if (name === DRAWN) return game.drawn.filter((d) => !d.gone && d.ink !== 'portal').flatMap(bodiesOf);
  const body = game.body(name);
  if (!body) throw new Error(`Level ${game.level.id}: unknown piece "${name}"`);
  // On a board that is cut into small ones, each of them has a floor and walls.
  const edge = game.panels?.edge(name);
  if (edge) return [body, edge];
  // A smashed crate touches nothing and is nowhere, so nothing but `broken` is true of it. The same goes for ashes, for melted snow and ice, for a plank that has snapped, and for a fox who has run off.
  const gone = game.crates?.isBroken(body) || game.fires?.isBurnt(body) || game.snow?.isMelted(body) || game.ice?.isMelted(body) || game.yard?.hasFled(body) || game.pigs?.isEaten(body) || game.keys?.isOpen(body);
  const top = game.bellows?.topOf(body);
  return gone ? [] : top ? [body, top] : [body];
}
