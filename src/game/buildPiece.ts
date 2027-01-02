import { BoxShape, CircleShape, PolygonShape, RevoluteJoint, Vec2 } from 'planck';
import type { Body, World } from 'planck';
import { isAsleep, shapeAnimal } from './animals';
import { shapeHive } from './bees';
import { shapeBellows } from './bellows';
import { shapeBell } from './bells';
import { BELT_GRIP } from './belts';
import { shapeCannon } from './cannon';
import { shapeCan } from './cans';
import { coatGrip } from './coat';
import { shapeCart } from './carts';
import { DEG } from './geometry';
import { shapeCone } from './geyser';
import { isHub } from './gears';
import { shapeHerder } from './herd';
import { isAirship, shapeAirship } from './hotair';
import { shapeSleeper } from './hush';
import { shapeJelly } from './jelly';
import { shapeCage, shapeKey } from './keys';
import { METAL_DENSITY } from './magnets';
import { shapeMill } from './mills';
import { shapeMound } from './mole';
import { paceIn, weightIn } from './moon';
import { shapePig } from './pig';
import { shapeLid } from './paint';
import { isCorn, rollOf } from './popcorn';
import { shapeSling } from './sling';
import { shapeScarecrow } from './scarecrows';
import { nailOf, shapeHalf } from './snaps';
import { shapeSnips } from './snips';
import { weighs } from './talents';
import { shapeTractor } from './tractor';
import type { PieceDef, ZoneDef } from './types';
import { isOnFeet } from './walkers';
import { foxFacing, shapeFox } from './yard';
import { shapePost } from './zip';

/**
 * Turn a piece definition into a physics body. `ground` is what pivoted pieces are pinned to.
 * Cups and carts also get a zone covering their inside, named `<id>.inside`.
 */
export function buildPiece(world: World, ground: Body, def: PieceDef): { body: Body; zone?: ZoneDef } {
  let zone: ZoneDef | undefined;
  const s = def.shape;
  const isStar = s.kind === 'star';
  const body = world.createBody({
    type: (s.kind === 'fox' && def.patrol) || def.gate || def.whirl ? 'kinematic' : def.fixed || isStar || def.mushroom || s.kind === 'fox' ? 'static' : 'dynamic',
    position: new Vec2(def.x, def.y),
    angle: (def.angle ?? 0) * DEG,
    bullet: s.kind === 'ball' && !isCorn(def),
    fixedRotation: isOnFeet(def),
    // Iron rolls to a stop sooner than a hen does, as it may well have been flung there by a magnet.
    angularDamping: (s.kind !== 'ball' ? 0.05 : def.metal ? 0.8 : isCorn(def) ? rollOf(def) : 0.25) * paceIn(world),
  });
  const mat = {
    density: (def.density ?? (def.metal ? METAL_DENSITY : 1)) * weighs(def),
    friction: coatGrip(def) ?? def.friction ?? (def.belt ? BELT_GRIP : 0.5),
    restitution: def.bounce ?? (s.kind === 'ball' ? 0.2 : 0.05),
  };
  switch (s.kind) {
    case 'ball':
      // Nothing can bump into a firefly, or into a drop of ink (see drops.ts).
      body.createFixture({ shape: new CircleShape(s.r), ...mat, isSensor: Boolean(def.firefly || def.inkDrop) });
      break;
    case 'goat':
    case 'crow':
      shapeAnimal(body, def, mat);
      break;
    case 'dog':
    case 'sheep':
      if (isAsleep(def)) shapeSleeper(body, def);
      else shapeHerder(body, def);
      break;
    case 'pig':
      shapePig(body, def);
      break;
    case 'cart':
      zone = shapeCart(body, def.id, s, mat);
      break;
    case 'tractor':
      shapeTractor(body, def, mat);
      break;
    case 'box':
      if (def.bees) shapeHive(body, def, mat);
      else if (def.bellows) shapeBellows(body, def, mat);
      else if (def.bell) shapeBell(body, def, mat);
      else if (def.sling) shapeSling(body, def, mat);
      else if (def.snips) shapeSnips(body, def, mat);
      else if (def.mole) shapeMound(body, def, mat);
      else if (def.cannon) shapeCannon(body, def, mat);
      else if (def.geyser) shapeCone(body, def, mat);
      else if (def.cable) shapePost(body, def);
      else if (def.pours) shapeCan(body, def, mat);
      else if (def.jelly) shapeJelly(body, def, mat);
      else if (def.half) shapeHalf(body, def, mat);
      else if (isHub(def)) body.createFixture({ shape: new CircleShape(s.w / 2), isSensor: true });
      else if (def.key) shapeKey(body, def, mat);
      else if (def.cage) shapeCage(body, s, mat);
      else if (def.scarecrow) shapeScarecrow(body, def, mat);
      // Air, that nothing bumps into. What it does is in whirl.ts.
      else if (def.whirl) body.createFixture({ shape: new BoxShape(s.w / 2, s.h / 2), isSensor: true, filterMaskBits: 0 });
      else body.createFixture({ shape: new BoxShape(s.w / 2, s.h / 2), ...mat, isSensor: Boolean(def.mushroom) });
      break;
    case 'poly':
      body.createFixture({ shape: new PolygonShape(s.points.map(([x, y]) => new Vec2(x, y))), ...mat });
      break;
    case 'cup': {
      const { w, h, t } = s;
      body.createFixture({ shape: new BoxShape(w / 2, t / 2, new Vec2(0, -h / 2 + t / 2)), ...mat });
      body.createFixture({ shape: new BoxShape(t / 2, h / 2, new Vec2(-w / 2 + t / 2, 0)), ...mat });
      body.createFixture({ shape: new BoxShape(t / 2, h / 2, new Vec2(w / 2 - t / 2, 0)), ...mat });
      if (def.takes && !def.metal) shapeLid(body, s, mat);
      if (isAirship(def)) shapeAirship(body, def);
      zone = {
        id: `${def.id}.inside`,
        on: def.id,
        x: 0,
        y: t / 2,
        w: w - 2 * t,
        h: h - t,
        hidden: true,
      };
      break;
    }
    case 'plank': {
      const { w, h } = s;
      body.createFixture({ shape: new BoxShape(w / 2, h / 2), ...mat });
      if (s.lip) {
        for (const side of [-1, 1]) {
          body.createFixture({
            shape: new BoxShape(h / 2, s.lip / 2, new Vec2(side * (w / 2 - h / 2), h / 2 + s.lip / 2)),
            ...mat,
          });
        }
      }
      break;
    }
    case 'fox':
      shapeFox(body, def, foxFacing(def));
      break;
    case 'mill':
      shapeMill(body, def);
      break;
    case 'star':
      body.createFixture({ shape: new CircleShape(s.r), isSensor: true });
      break;
  }
  if (def.pivot) {
    const limit = def.pivotLimit;
    // Joint angles are measured from the starting pose, so shift the limits by it.
    const start = def.angle ?? 0;
    world.createJoint(
      new RevoluteJoint(
        {
          // Halves of a plank swing down to the floor. Seesaws are made to go through it.
          collideConnected: Boolean(def.half),
          enableLimit: limit !== undefined,
          lowerAngle: (-(limit ?? 0) - start) * DEG,
          upperAngle: ((limit ?? 0) - start) * DEG,
          enableMotor: true,
          motorSpeed: 0,
          maxMotorTorque: (def.pivotFriction ?? 0.2) * weightIn(world),
        },
        ground,
        body,
        // Half a plank turns on its nail, also if it has been turned or stretched in free play since.
        def.half ? body.getWorldPoint(new Vec2(...nailOf(def))) : new Vec2(def.pivot[0], def.pivot[1]),
      ),
    );
  }
  return { body, zone };
}
