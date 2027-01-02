import { PEN_IDS } from '../game/nibs';
import { INK_IDS } from '../game/inks';
import { canLever, canStop } from '../game/levers';
import { canPlace } from '../game/placing';
import { TALENTS, canHaveTalent } from '../game/talents';
import { ROW, type Boundary, type Cond, type LevelDef, type PieceDef, type Rect, type Season, type ShapeDef, type StampId, type Vec, type ZoneDef } from '../game/types';
import { canYoke } from '../game/yokes';
import { SKINS } from './catalog';
import { MOST, NUM, TEXT, fit, type Num } from './limits';

/**
 * The gatekeeper. A shared link is untrusted, and so is whatever sits in storage, so nothing reaches
 * the engine, the painters or the screen without passing through `cleanLevel`. It builds a new object
 * out of known fields only: numbers are clamped, and anything that has no sensible reading (a piece
 * nobody has heard of, a goal about a piece that isn't there) turns the whole level down.
 */

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const STAMPS: StampId[] = ['dot', 'stick', 'pole', 'vee', 'hook', 'bowl', 'ring', 'zigzag'];
const HELD = ['middle', 'ends'] as const;

class Bad extends Error {}
const bad = (why: string): never => {
  throw new Bad(why);
};

type Raw = Record<string, unknown>;
const record = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : bad('not an object'));

function list(v: unknown, most: number): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > most) return bad('not a short enough list');
  return v;
}

const num = (v: unknown, n: Num): number => fit(v, n) ?? bad('not a number');
const maybe = (v: unknown, n: Num): number | undefined => (v === undefined ? undefined : num(v, n));

/**
 * Plain text for a label. Drops control characters and the invisible ones that can reverse or hide
 * text, and piles of accents that would spill over the lines around it.
 */
export function cleanText(v: unknown, most: number): string {
  if (typeof v !== 'string') return '';
  const s = v
    // Far more than could be kept, so that a huge string costs nothing.
    .slice(0, most * 8)
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Zs}\p{Zl}\p{Zp}]+/gu, ' ')
    // The two joiners stay: emoji and several scripts need them.
    .replace(/(?![\u200c\u200d])[\p{Cf}\p{Cs}\p{Co}]/gu, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .trim();
  return Array.from(s).slice(0, most).join('').trimEnd();
}

/** Names that conditions already use for other things. */
const TAKEN = new Set(['drawn', 'floor', 'leftWall', 'rightWall']);
const WALLS: ReadonlySet<unknown> = new Set<Boundary>(['floor', 'leftWall', 'rightWall']);

function cleanId(v: unknown, used: Set<string>): string {
  // No dots: `<piece>.inside` names the zone in a basket.
  if (typeof v !== 'string' || !/^[\w-]{1,24}$/.test(v) || TAKEN.has(v) || used.has(v)) return bad('bad id');
  used.add(v);
  return v;
}

/** Every corner must bulge outwards by a visible amount, or the physics engine can't use the shape. */
function convex(p: Vec[]): boolean {
  let area = 0;
  let sign = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    area += (a[0] * b[1] - b[0] * a[1]) / 2;
    for (let k = 0; k < p.length; k++) {
      if (k === i || k === (i + 1) % p.length) continue;
      const cross = (b[0] - a[0]) * (p[k][1] - a[1]) - (b[1] - a[1]) * (p[k][0] - a[0]);
      if (Math.abs(cross) < 0.005) return false;
      if (sign && Math.sign(cross) !== sign) return false;
      sign = Math.sign(cross);
    }
  }
  return Math.abs(area) > 0.02;
}

const vec = (v: unknown, nx: Num, ny: Num): Vec => {
  if (!Array.isArray(v) || v.length !== 2) return bad('not a point');
  return [num(v[0], nx), num(v[1], ny)];
};

function cleanShape(v: unknown, isFan: boolean): ShapeDef {
  const s = record(v);
  switch (s.kind) {
    case 'ball':
    case 'star':
      return { kind: s.kind, r: num(s.r, NUM.radius) };
    case 'box':
      return { kind: 'box', w: num(s.w, NUM.side), h: num(s.h, isFan ? NUM.fanH : NUM.side) };
    case 'poly': {
      const points = list(s.points, MOST.corners).map((p) => vec(p, NUM.corner, NUM.corner));
      if (points.length < 3 || !convex(points)) bad('not a solid shape');
      return { kind: 'poly', points };
    }
    case 'cup': {
      const w = num(s.w, NUM.cupW);
      const h = num(s.h, NUM.cupH);
      return { kind: 'cup', w, h, t: num(s.t, NUM.cupT) };
    }
    case 'plank': {
      const lip = maybe(s.lip, NUM.lip);
      return { kind: 'plank', w: num(s.w, NUM.side), h: num(s.h, NUM.side), ...(lip ? { lip } : {}) };
    }
    case 'fox':
      return { kind: 'fox', w: num(s.w, NUM.foxW) };
    case 'mill':
      return { kind: 'mill', r: num(s.r, NUM.millR), sails: num(s.sails, NUM.sails) };
    case 'cart':
      return { kind: 'cart', w: num(s.w, NUM.cartW), h: num(s.h, NUM.cartH) };
    case 'goat':
      return { kind: 'goat', w: num(s.w, NUM.goatW) };
    case 'crow':
      return { kind: 'crow', w: num(s.w, NUM.crowW) };
    case 'pig':
      return { kind: 'pig', w: num(s.w, NUM.pigW) };
    case 'dog':
      return { kind: 'dog', w: num(s.w, NUM.dogW) };
    case 'sheep':
      return { kind: 'sheep', w: num(s.w, NUM.sheepW) };
    case 'tractor':
      return { kind: 'tractor', w: num(s.w, NUM.tractorW) };
    default:
      return bad('unknown shape');
  }
}

function cleanPiece(v: unknown, used: Set<string>): PieceDef {
  const r = record(v);
  const isBox = record(r.shape).kind === 'box';
  const wind = r.wind !== undefined && isBox ? record(r.wind) : undefined;
  const shape = cleanShape(r.shape, Boolean(wind));
  const spring = !wind && isBox ? maybe(r.spring, NUM.spring) : undefined;
  const magnet = !wind && !spring && isBox && r.magnet !== undefined ? record(r.magnet) : undefined;
  const button = !wind && !spring && !magnet && isBox && r.button !== undefined ? record(r.button) : undefined;
  const gate = !wind && !spring && !magnet && !button && isBox && r.gate !== undefined ? record(r.gate) : undefined;
  const plain = isBox && !wind && !spring && !magnet && !button && !gate;
  const burrow = plain && r.burrow !== undefined ? record(r.burrow) : undefined;
  const belt = plain && !burrow ? maybe(r.belt, NUM.belt) : undefined;
  const sling = plain && !burrow && !belt ? maybe(r.sling, NUM.sling) : undefined;
  const snips = plain && !burrow && !belt && !sling && r.snips !== undefined ? record(r.snips) : undefined;
  // What else a fixed box can be. The first of these that is there wins.
  const other = plain && !burrow && !belt && !sling && !snips;
  const bees = other ? maybe(r.bees, NUM.bees) : undefined;
  const mole = other && !bees && r.mole !== undefined ? record(r.mole) : undefined;
  const mushroom = other && !bees && !mole && (r.mushroom === 'shrink' || r.mushroom === 'grow') ? r.mushroom : undefined;
  const rod = other && !bees && !mole && !mushroom && r.rod === true;
  const oneway = other && !bees && !mole && !mushroom && !rod && r.oneway === true;
  const rest = other && !bees && !mole && !mushroom && !rod && !oneway;
  const vine = rest ? maybe(r.vine, NUM.vine) : undefined;
  const hub = rest && !vine && r.hub !== undefined ? record(r.hub) : undefined;
  const geyser = rest && !vine && !hub && r.geyser !== undefined ? record(r.geyser) : undefined;
  const bell = rest && !vine && !hub && !geyser ? maybe(r.bell, NUM.bell) : undefined;
  const last = rest && !vine && !hub && !geyser && !bell;
  const scale = last && r.scale !== undefined ? record(r.scale) : undefined;
  const beam = last && !scale ? maybe(r.beam, NUM.beam) : undefined;
  const bud = last && !scale && !beam ? maybe(r.bud, NUM.bud) : undefined;
  const free = last && !scale && !beam && !bud;
  const wand = free && r.wand !== undefined ? record(r.wand) : undefined;
  const dye = free && !wand ? maybe(r.dye, NUM.colour) : undefined;
  const cannon = free && !wand && !dye && r.cannon !== undefined ? record(r.cannon) : undefined;
  const open = free && !wand && !dye && !cannon;
  const cable = open && r.cable !== undefined ? record(r.cable) : undefined;
  const whirl = open && !cable && r.whirl !== undefined ? record(r.whirl) : undefined;
  const silo = open && !cable && !whirl && r.silo !== undefined ? record(r.silo) : undefined;
  const locked = open && !cable && !whirl && !silo ? maybe(r.locked, NUM.sign) : undefined;
  const cage = open && !cable && !whirl && !silo && !locked ? maybe(r.cage, NUM.sign) : undefined;
  const blooms = open && !cable && !whirl && !silo && !locked && !cage && (r.blooms === 'day' || r.blooms === 'night') ? r.blooms : undefined;
  const bellows = open && !cable && !whirl && !silo && !locked && !cage && !blooms && r.bellows !== undefined ? record(r.bellows) : undefined;
  const scarecrow = open && !cable && !whirl && !silo && !locked && !cage && !blooms && !bellows ? maybe(r.scarecrow, NUM.scarecrowReach) : undefined;
  const lever = open && !cable && !whirl && !silo && !locked && !cage && !blooms && !bellows && !scarecrow && r.lever !== undefined ? record(r.lever) : undefined;
  const planet = shape.kind === 'ball' && r.planet !== undefined ? record(r.planet) : undefined;
  // A planet may be bigger than other balls.
  if (planet && shape.kind === 'ball') shape.r = num(record(r.shape).r, NUM.planetR);
  const firefly = shape.kind === 'ball' && !planet && r.firefly === true;
  const inkDrop = shape.kind === 'ball' && !planet && !firefly ? maybe(r.inkDrop, NUM.inkDrop) : undefined;
  const isMill = shape.kind === 'mill';
  const ratchet = isMill && (r.ratchet === 'left' || r.ratchet === 'right') ? r.ratchet : undefined;
  const isPig = shape.kind === 'pig' || shape.kind === 'dog' || shape.kind === 'sheep';
  const isCart = shape.kind === 'cart';
  const isTractor = shape.kind === 'tractor';
  const isGoat = shape.kind === 'goat';
  const isCrow = shape.kind === 'crow';
  const nailed = Boolean(wind || spring || magnet || button || gate || burrow || belt || sling || snips || bees || mole || mushroom || rod || oneway || vine || hub || geyser || bell || scale || beam || bud || wand || dye || cannon || cable || whirl || silo || locked || cage || blooms || bellows || scarecrow || lever || planet || firefly || inkDrop || isMill || isGoat || isCrow);
  const isFox = shape.kind === 'fox';
  const patrol = isFox && r.patrol !== undefined ? record(r.patrol) : undefined;
  // Fans, trampolines, magnets, buttons, gates, burrows, belts, slingshots, scissors and mills only work nailed down. A cart would be no use so. A corn target has no weight to fix.
  const fixed = shape.kind !== 'star' && !isCart && !isTractor && !isPig && (r.fixed === true || nailed);
  const swings = r.pivot !== undefined && !fixed && !isFox && !isCart && !isTractor && !isPig && shape.kind !== 'star';

  const out: PieceDef = { id: cleanId(r.id, used), shape, x: num(r.x, NUM.x), y: num(r.y, NUM.y) };
  const angle = maybe(r.angle, NUM.angle);
  if (angle) out.angle = angle === -180 ? 180 : angle;
  if (fixed) out.fixed = true;
  // A key looks like a key, whatever it is made of.
  const isKey = !fixed && (isBox || shape.kind === 'ball') && r.key !== undefined;
  const skin = planet || firefly || inkDrop || isKey ? undefined : SKINS[shape.kind].find((s) => s === r.skin);
  if (skin) out.skin = skin;
  for (const key of ['density', 'friction', 'bounce'] as const) {
    const n = maybe(r[key], NUM[key]);
    if (n !== undefined) out[key] = n;
  }
  if (swings) {
    out.pivot = vec(r.pivot, NUM.x, NUM.y);
    for (const key of ['pivotLimit', 'pivotFriction'] as const) {
      const n = maybe(r[key], NUM[key]);
      if (n !== undefined) out[key] = n;
    }
  }
  if (wind) out.wind = { reach: num(wind.reach, NUM.reach), push: num(wind.push, NUM.push) };
  if (spring) out.spring = spring;
  const fragile = maybe(r.fragile, NUM.fragile);
  if (fragile && !fixed && !isFox && !isPig && !isTractor && shape.kind !== 'star') out.fragile = fragile;
  const breaks = !nailed && isBox && !out.fragile ? maybe(r.breaks, NUM.breaks) : undefined;
  if (breaks) out.breaks = breaks;
  if (breaks && r.skin === 'glass') out.skin = 'glass';
  // Nailed down it is iron for magnet ink to hold on to, if it is nothing else.
  if (r.metal === true && !nailed && !breaks && !out.fragile && (isBox || shape.kind === 'ball' || shape.kind === 'cup')) out.metal = true;
  if (magnet) out.magnet = { reach: num(magnet.reach, NUM.magnetReach), pull: num(magnet.pull, NUM.pull) };
  if (button) {
    const load = maybe(button.load, NUM.load);
    out.button = {
      // Looked up once every piece is known.
      ...(typeof button.opens === 'string' ? { opens: button.opens } : {}),
      ...(load ? { load } : {}),
      ...(button.stays === true ? { stays: true } : {}),
    };
  }
  if (gate) out.gate = { to: vec(gate.to, NUM.x, NUM.y) };
  if (burrow) out.burrow = typeof burrow.to === 'string' ? { to: burrow.to } : {};
  if (belt) out.belt = belt;
  if (ratchet) out.ratchet = ratchet;
  else if (isMill) out.turn = maybe(r.turn, NUM.turn) || 60;
  if (r.wired === true && (wind || magnet || gate || belt || out.turn || (hub && num(hub.turn, NUM.turn) !== 0))) out.wired = true;
  if (bees) out.bees = bees;
  if (mole) {
    const every = num(mole.every, NUM.moleEvery);
    const first = maybe(mole.first, NUM.moleEvery);
    out.mole = { every, ...(first && first !== every ? { first } : {}), kick: num(mole.kick, NUM.moleKick) };
  }
  if (mushroom) out.mushroom = mushroom;
  if (rod) out.rod = true;
  // As a thick one, it could swallow things whole.
  if (oneway && shape.kind === 'box') {
    out.oneway = true;
    out.shape = { ...shape, h: Math.min(0.5, Math.max(0.15, shape.h)) };
  }
  if (vine) out.vine = vine;
  // Which gate it winds is looked up once every piece is known.
  if (hub) out.hub = { turn: num(hub.turn, NUM.turn), ...(typeof hub.opens === 'string' ? { opens: hub.opens } : {}) };
  if (geyser) {
    const every = num(geyser.every, NUM.geyserEvery);
    const first = maybe(geyser.first, NUM.geyserEvery);
    out.geyser = { every, ...(first && first !== every ? { first } : {}), lasts: num(geyser.lasts, NUM.geyserLasts), high: num(geyser.high, NUM.geyserHigh) };
  }
  if (bell) out.bell = bell;
  if (scale) out.scale = { arm: num(scale.arm, NUM.scaleArm), drop: num(scale.drop, NUM.scaleDrop) };
  // Its post stands upright.
  if (scale) delete out.angle;
  if (beam) out.beam = beam;
  if (bud) out.bud = bud;
  if (wand) {
    const every = num(wand.every, NUM.wandEvery);
    const first = maybe(wand.first, NUM.wandEvery);
    out.wand = { every, ...(first && first !== every ? { first } : {}), size: num(wand.size, NUM.wandSize) };
  }
  if (dye) out.dye = dye;
  const takes = shape.kind === 'cup' && !out.metal ? maybe(r.takes, NUM.colour) : undefined;
  if (takes) out.takes = takes;
  if (cannon) out.cannon = { power: num(cannon.power, NUM.cannonPower), fuse: num(cannon.fuse, NUM.cannonFuse) };
  if (cable) out.cable = { to: vec(cable.to, NUM.x, NUM.y) };
  if (whirl) out.whirl = { to: num(whirl.to, NUM.x), speed: num(whirl.speed, NUM.whirlSpeed), lifts: num(whirl.lifts, NUM.whirlLifts) };
  // Both stand upright.
  if (cable || whirl) delete out.angle;
  if (silo) {
    const first = maybe(silo.first, NUM.grainFirst);
    out.silo = { grains: num(silo.grains, NUM.grains), every: num(silo.every, NUM.grainEvery), ...(first ? { first } : {}) };
  }
  if (locked) out.locked = locked;
  if (cage) out.cage = cage;
  // There has to be some room in it.
  if (cage && shape.kind === 'box') out.shape = { kind: 'box', w: Math.max(0.5, shape.w), h: Math.max(0.5, shape.h) };
  if (blooms) out.blooms = blooms;
  if (scarecrow) out.scarecrow = scarecrow;
  // It is one thing only, but it can stand loose, to be knocked over: then it is nailed down only if it says so.
  if (scarecrow && r.fixed !== true) delete out.fixed;
  // What it moves is checked with the whole level.
  if (lever) {
    const ends = (from: unknown) => list(from, MOST.leverEnds).map((id) => (typeof id === 'string' ? id : bad('a lever for nothing')));
    out.lever = { to: ends(lever.to), ...(lever.off !== undefined ? { off: ends(lever.off) } : {}) };
  }
  if (bellows) out.bellows = { reach: num(bellows.reach, NUM.bellowsReach), force: num(bellows.force, NUM.bellowsForce), ...(bellows.left === true ? { left: true } : {}) };
  if (firefly) out.firefly = true;
  if (inkDrop) out.inkDrop = inkDrop;
  if (planet) out.planet = { reach: num(planet.reach, NUM.planetReach), pull: num(planet.pull, NUM.planetPull) };
  if (sling) out.sling = sling;
  if (snips) {
    const every = num(snips.every, NUM.snips);
    const first = maybe(snips.first, NUM.snips);
    out.snips = { every, ...(first && first !== every ? { first } : {}) };
  }
  const solid = !nailed && !isFox && !isPig && !isTractor && shape.kind !== 'star';
  if (r.fire === true && solid && !out.fragile && !breaks && (isBox || shape.kind === 'ball')) out.fire = true;
  // Birds get singed instead, and iron doesn't mind.
  const burns = solid && !out.fire && !out.metal && out.skin !== 'glass' && shape.kind !== 'ball' ? maybe(r.burns, NUM.burns) : undefined;
  if (burns) out.burns = burns;
  const follows = solid && !fixed && !swings && !out.fire && !out.metal && shape.kind === 'ball' && skin === 'chick' ? maybe(r.follows, NUM.follows) : undefined;
  if (follows) out.follows = follows;
  const hatches = solid && !fixed && !swings && !out.fire && !out.metal && shape.kind === 'ball' && skin === 'egg' ? maybe(r.hatches, NUM.hatches) : undefined;
  if (hatches) out.hatches = hatches;
  const pops = solid && !fixed && !swings && !out.fire && !out.metal && !out.fragile && shape.kind === 'ball' && !isKey && r.skin === 'kernel' ? maybe(r.pops, NUM.pops) : undefined;
  if (pops) out.pops = pops;
  // Without that it is popcorn from the start.
  if (!isKey && solid && !fixed && !swings && !out.fire && !out.metal && !out.fragile && shape.kind === 'ball' && r.skin === 'kernel') out.skin = 'kernel';
  // Only a hen does. At 0 she would just stand there.
  const walks = !isKey && solid && !fixed && !swings && !out.fire && !out.metal && !out.fragile && shape.kind === 'ball' && (out.skin ?? 'hen') === 'hen' ? maybe(r.walks, NUM.walks) : undefined;
  if (walks) out.walks = walks;
  // A rooster who goes for the corn: loose, a bird's size, and nothing else at the same time. Where he goes is checked with the whole level.
  if (r.rival !== undefined && !walks && !isKey && solid && !fixed && !swings && !out.fire && !out.metal && !out.fragile && shape.kind === 'ball' && (out.skin ?? 'hen') === 'hen') {
    const rival = record(r.rival);
    out.rival = { speed: num(rival.speed, NUM.rivalSpeed), to: typeof rival.to === 'string' ? rival.to : bad('a rooster with nowhere to go') };
  }
  if (r.coat !== undefined && fixed && !nailed && !out.fire && !burns && !breaks && (isBox || shape.kind === 'poly')) {
    if (r.coat === 'ice' || r.coat === 'snow') out.coat = r.coat;
  }
  const lamp = isBox && solid && !out.fire && !burns && !breaks && !out.metal && !out.coat ? maybe(r.lamp, NUM.lamp) : undefined;
  if (lamp) out.lamp = lamp;
  const bare = isBox && solid && !out.fire && !burns && !breaks && !out.fragile && !out.metal && !out.coat && !lamp && r.battery !== true && r.bulb === undefined;
  const electric = isBox && solid && !out.fire && !burns && !breaks && !out.fragile && !out.metal && !out.coat && !lamp;
  if (electric && r.battery === true) out.battery = true;
  const bulb = electric && !out.battery ? maybe(r.bulb, NUM.bulb) : undefined;
  if (bulb) out.bulb = bulb;
  const lift = bare && !fixed && !swings && r.lift !== undefined ? record(r.lift) : undefined;
  // It hangs level. Who is on the other end is looked up once every piece is known.
  if (lift) delete out.angle;
  if (lift) out.lift = { top: num(lift.top, NUM.y), ...(typeof lift.to === 'string' ? { to: lift.to } : {}) };
  const rocket = bare && !fixed && !swings && !lift && r.rocket !== undefined ? record(r.rocket) : undefined;
  if (rocket) out.rocket = { push: num(rocket.push, NUM.rocketPush), lasts: num(rocket.lasts, NUM.rocketLasts) };
  const melts = bare && !lift && !rocket ? maybe(r.melts, NUM.melts) : undefined;
  if (melts) out.melts = melts;
  // It can burn as well, unlike the others.
  const pours = bare && !fixed && !lift && !rocket && !melts ? maybe(r.pours, NUM.pours) : undefined;
  if (pours) out.pours = pours;
  if (pours && r.faces === 'left') out.faces = 'left';
  const snaps = (bare || (burns && isBox && !breaks && !out.fragile)) && !lift && !rocket && !melts && !pours ? maybe(r.snaps, NUM.snaps) : undefined;
  if (snaps) out.snaps = snaps;
  const loose = bare && !fixed && !swings && !lift && !rocket && !melts && !pours && !snaps;
  const isToken = shape.kind === 'ball' && solid && !fixed && !swings && !out.fire && !out.metal && !out.fragile;
  const key = isKey && (loose || isToken) ? maybe(r.key, NUM.sign) : undefined;
  if (key) out.key = key;
  // Which end its ring is at.
  if (key && isBox && r.faces === 'left') out.faces = 'left';
  const jelly = loose && !key ? maybe(r.jelly, NUM.jelly) : undefined;
  if (jelly) out.jelly = jelly;
  if (jelly) delete out.skin;
  if (loose && !key && !jelly && r.skin === 'domino') out.skin = 'domino';
  // One thing to carry a basket through the air is enough.
  const flies = shape.kind === 'cup' && solid && !fixed && !swings && !out.metal && !out.fragile && !burns && !takes;
  const hangs = flies ? maybe(r.hangs, NUM.hangs) : undefined;
  if (hangs) out.hangs = hangs;
  if (flies && !hangs && r.soars !== undefined) {
    const soars = record(r.soars);
    out.soars = { lift: num(soars.lift, NUM.lift), cools: num(soars.cools, NUM.cools) };
  }
  if (isGoat) {
    out.butts = maybe(r.butts, NUM.butts) ?? 8;
    if (r.faces === 'left') out.faces = 'left';
  }
  if (isPig) {
    if (shape.kind === 'pig') out.trots = maybe(r.trots, NUM.trots) ?? 1.2;
    // A dog with nothing to do is asleep, or else he is a sheepdog.
    else if (shape.kind === 'dog' && r.herds === undefined && r.naps !== undefined) out.naps = num(r.naps, NUM.naps);
    else if (shape.kind === 'dog') out.herds = maybe(r.herds, NUM.herds) ?? 2.5;
    else out.shies = maybe(r.shies, NUM.shies) ?? 2;
    if (r.faces === 'left') out.faces = 'left';
  }
  if (isTractor) {
    const drives = maybe(r.drives, NUM.turn);
    if (drives) out.drives = drives;
  }
  if (isCrow) out.drops = r.drops === undefined ? [out.x, out.y] : vec(r.drops, NUM.x, NUM.y);
  if (isFox) {
    const nerve = maybe(r.nerve, NUM.nerve);
    if (nerve) out.nerve = nerve;
    if (r.cunning === true && patrol) out.cunning = true;
  }
  if (patrol) {
    const speed = maybe(patrol.speed, NUM.speed);
    out.patrol = { to: num(patrol.to, NUM.x), ...(speed ? { speed } : {}) };
  } else if (isFox && r.faces === 'left') out.faces = 'left';
  // Anything loose that has a shape to hang under one: a bird, an egg, a crate.
  if (r.chute === true && solid && !fixed && !swings && (isBox || shape.kind === 'ball') && !out.rival) out.chute = true;
  // Both are for a hen who can move and is nothing else. Who is at the other end of the string is checked with the whole level.
  const isBird = !isKey && solid && !out.fire && !out.metal && !out.fragile && shape.kind === 'ball';
  if (r.yoke !== undefined && isBird && canYoke(out)) {
    const yoke = record(r.yoke);
    out.yoke = { to: typeof yoke.to === 'string' ? yoke.to : bad('a string with one end'), length: num(yoke.length, NUM.yokeLength), ...(yoke.over === true && { over: true }) };
  }
  if (r.talent !== undefined && isBird && canHaveTalent(out)) out.talent = TALENTS.find((t) => t === r.talent) ?? bad('unknown talent');
  return out;
}

/** An area given by its bottom-left corner. It is cut to the board, and has to leave something behind. */
function cleanArea(v: unknown): Rect {
  const r = record(v);
  const x = num(r.x, NUM.x);
  const y = num(r.y, NUM.y);
  const w = num(Math.min(num(r.w, NUM.area), NUM.x.max - x), { ...NUM.area, min: 0 });
  const h = num(Math.min(num(r.h, NUM.area), NUM.y.max - y), { ...NUM.area, min: 0 });
  if (w < NUM.area.min || h < NUM.area.min) bad('area off the board');
  return { x, y, w, h };
}

/** A line that is there from the start. */
function cleanLine(v: unknown): NonNullable<LevelDef['sketch']>[number] {
  const r = record(v);
  const points = list(r.points, MOST.sketchPoints).map((p) => vec(p, NUM.x, NUM.y));
  if (!points.length) bad('a line without points');
  const ink = r.ink === undefined ? 'normal' : (INK_IDS.find((k) => k === r.ink) ?? bad('unknown ink'));
  const held = HELD.find((k) => k === r.held);
  return { points, ...(ink !== 'normal' && { ink }), ...(held && { held }) };
}

function cleanZone(v: unknown, used: Set<string>): ZoneDef {
  const r = record(v);
  // The engine also knows zones that ride on a piece or can't be seen. The editor makes neither.
  if (r.on !== undefined || r.hidden !== undefined) bad('unsupported zone');
  return { id: cleanId(r.id, used), x: num(r.x, NUM.x), y: num(r.y, NUM.y), w: num(r.w, NUM.area), h: num(r.h, NUM.area) };
}

function cleanCond(v: unknown, pieces: PieceDef[], zones: ZoneDef[], inside = false): Cond {
  const r = record(v);
  const piece = (id: unknown): string => pieces.find((p) => p.id === id)?.id ?? bad('no such piece');
  const target = (id: unknown): string => (id === 'drawn' ? 'drawn' : piece(id));
  switch (r.type) {
    case 'touch':
      return { type: 'touch', a: target(r.a), b: WALLS.has(r.b) ? (r.b as Boundary) : target(r.b) };
    case 'inZone': {
      const zone =
        zones.find((z) => z.id === r.zone)?.id ??
        pieces.filter((p) => p.shape.kind === 'cup' || p.shape.kind === 'cart').map((p) => `${p.id}.inside`).find((id) => id === r.zone);
      return { type: 'inZone', a: target(r.a), zone: zone ?? bad('no such zone') };
    }
    case 'above':
    case 'below':
      return { type: r.type, a: target(r.a), y: num(r.y, NUM.y) };
    case 'tilted':
      return { type: 'tilted', a: piece(r.a), min: num(r.min, NUM.tilt) };
    case 'broken':
      return { type: 'broken', a: pieces.find((p) => p.id === r.a && (p.breaks || p.snaps))?.id ?? bad('no such crate') };
    case 'melted':
      return { type: 'melted', a: pieces.find((p) => p.id === r.a && p.melts)?.id ?? bad('no such ice') };
    case 'powered':
      return { type: 'powered', a: pieces.find((p) => p.id === r.a && (p.battery || p.bulb || p.wired))?.id ?? bad('nothing that takes power') };
    case 'hatched':
      return { type: 'hatched', a: pieces.find((p) => p.id === r.a && p.hatches)?.id ?? bad('no such egg') };
    case 'eaten':
      return { type: 'eaten', a: pieces.find((p) => p.id === r.a && (p.shape.kind === 'star' || p.skin === 'kernel'))?.id ?? bad('no such corn') };
    case 'struck':
      return { type: 'struck', a: piece(r.a) };
    case 'grown':
      return { type: 'grown', a: pieces.find((p) => p.id === r.a && p.vine)?.id ?? bad('no such vine') };
    case 'spinning':
      return { type: 'spinning', a: pieces.find((p) => p.id === r.a && p.hub)?.id ?? bad('no such hub') };
    case 'popped':
      return { type: 'popped', a: pieces.find((p) => p.id === r.a && p.skin === 'kernel')?.id ?? bad('no such kernel') };
    case 'rung':
      return { type: 'rung', a: pieces.find((p) => p.id === r.a && p.bell)?.id ?? bad('no such bell') };
    case 'balanced':
      return { type: 'balanced', a: pieces.find((p) => p.id === r.a && p.scale)?.id ?? bad('no such scales') };
    case 'bloomed':
      return { type: 'bloomed', a: pieces.find((p) => p.id === r.a && p.bud)?.id ?? bad('no such bud') };
    case 'woken':
      return { type: 'woken', a: pieces.find((p) => p.id === r.a && p.naps)?.id ?? bad('no such sleeper') };
    case 'dyed':
      return { type: 'dyed', a: pieces.find((p) => p.id === r.a && !p.fixed && p.shape.kind !== 'star')?.id ?? bad('nothing to paint'), colour: num(r.colour, NUM.colour) };
    case 'toppled':
      return { type: 'toppled', a: pieces.some((p) => p.skin === 'domino' && (r.a === ROW || p.id === r.a)) ? String(r.a) : bad('no such domino') };
    case 'filled': {
      const into = zones.find((z) => z.id === r.a) ?? pieces.find((p) => p.id === r.a && (p.shape.kind === 'cup' || p.shape.kind === 'cart'));
      return { type: 'filled', a: into?.id ?? bad('nothing to fill'), grains: num(r.grains, NUM.grains) };
    }
    case 'unlocked':
      return { type: 'unlocked', a: pieces.find((p) => p.id === r.a && (p.locked || p.cage))?.id ?? bad('no such lock') };
    case 'burning':
    case 'burnt':
      return { type: r.type, a: pieces.find((p) => p.id === r.a && (p.burns || ((p.fire || p.rocket) && r.type === 'burning')))?.id ?? bad('nothing that burns') };
    case 'lit':
      return { type: 'lit', a: target(r.a) };
    case 'fled':
      return { type: 'fled', a: pieces.find((p) => p.id === r.a && p.nerve)?.id ?? bad('no such fox') };
    case 'not':
      if (inside) bad('nested too deep');
      return { type: 'not', cond: cleanCond(r.cond, pieces, zones, true) };
    default:
      return bad('unknown condition');
  }
}

/** Custom levels all have ids like this. Built-in ones never contain a colon, so the two can't meet. */
const ID = /^my:(\d{1,5})$/;
export const levelId = (scene: number): string => `my:${scene}`;
export const sceneOf = (id: unknown): number => {
  const m = typeof id === 'string' ? ID.exec(id) : null;
  return m ? num(Number(m[1]), NUM.scene) : 0;
};

/**
 * A safe copy of a level, or null if it can't be made sense of. A draft may still be missing a goal;
 * anything about to be played may not, as it would be won the moment it starts.
 */
export function cleanLevel(v: unknown, { draft = false } = {}): LevelDef | null {
  try {
    const r = record(v);
    const used = new Set<string>();
    const pieces = list(r.pieces, MOST.pieces).map((p) => cleanPiece(p, used));
    if (pieces.filter((p) => p.wind).length > MOST.fans) bad('too many fans');
    if (pieces.filter((p) => p.shape.kind === 'fox').length > MOST.foxes) bad('too many foxes');
    if (pieces.filter((p) => p.magnet).length > MOST.magnets) bad('too many magnets');
    for (const { button } of pieces) {
      if (button?.opens !== undefined && !pieces.some((p) => (p.gate || p.belt || p.silo) && p.id === button.opens)) bad('a button for nothing');
    }
    for (const { hub } of pieces) {
      if (hub?.opens !== undefined && !pieces.some((p) => p.gate && p.id === hub.opens)) bad('a hub for nothing');
    }
    if (pieces.filter((p) => p.burrow).length > MOST.burrows) bad('too many burrows');
    if (pieces.filter((p) => p.belt).length > MOST.belts) bad('too many belts');
    if (pieces.filter((p) => p.turn).length > MOST.mills) bad('too many mills');
    if (pieces.filter((p) => p.fire).length > MOST.fires) bad('too many fires');
    // In free play eggs may have hatched on top of those.
    if (pieces.filter((p) => p.follows).length > MOST.followers + MOST.hatching) bad('too many followers');
    if (pieces.filter((p) => p.sling).length > MOST.slings) bad('too many slingshots');
    if (pieces.filter((p) => p.snips).length > MOST.snips) bad('too many scissors');
    if (pieces.filter((p) => p.shape.kind === 'cart').length > MOST.carts) bad('too many carts');
    if (pieces.filter((p) => p.lamp).length > MOST.lamps) bad('too many lamps');
    if (pieces.filter((p) => p.lift).length > MOST.lifts) bad('too many lifts');
    if (pieces.filter((p) => p.rocket).length > MOST.rockets) bad('too many rockets');
    if (pieces.filter((p) => p.shape.kind === 'goat').length > MOST.goats) bad('too many goats');
    if (pieces.filter((p) => p.shape.kind === 'crow').length > MOST.crows) bad('too many crows');
    if (pieces.filter((p) => p.battery).length > MOST.batteries) bad('too many batteries');
    if (pieces.filter((p) => p.bulb).length > MOST.bulbs) bad('too many bulbs');
    if (pieces.filter((p) => p.rod).length > MOST.rods) bad('too many lightning rods');
    if (pieces.filter((p) => p.mushroom).length > MOST.mushrooms) bad('too many mushrooms');
    if (pieces.filter((p) => p.oneway).length > MOST.oneways) bad('too many one-way platforms');
    if (pieces.filter((p) => p.ratchet).length > MOST.turnstiles) bad('too many turnstiles');
    if (pieces.filter((p) => p.hatches).length > MOST.hatching) bad('too many hatching eggs');
    if (pieces.filter((p) => p.bees).length > MOST.hives) bad('too many hives');
    if (pieces.filter((p) => p.mole).length > MOST.moles) bad('too many moles');
    if (pieces.filter((p) => p.shape.kind === 'pig').length > MOST.pigs) bad('too many pigs');
    if (pieces.filter((p) => p.vine).length > MOST.vines) bad('too many vines');
    if (pieces.filter((p) => p.pours).length > MOST.cans) bad('too many watering cans');
    if (pieces.filter((p) => p.hub).length > MOST.hubs) bad('too many hubs');
    if (pieces.filter((p) => p.geyser).length > MOST.geysers) bad('too many geysers');
    if (pieces.filter((p) => p.skin === 'kernel').length > MOST.kernels) bad('too many kernels');
    if (pieces.filter((p) => p.herds).length > MOST.dogs) bad('too many dogs');
    if (pieces.filter((p) => p.shies).length > MOST.sheep) bad('too many sheep');
    if (pieces.filter((p) => p.bell).length > MOST.bells) bad('too many bells');
    if (pieces.filter((p) => p.scale).length > MOST.scales) bad('too many scales');
    if (pieces.filter((p) => p.beam).length > MOST.spotlights) bad('too many spotlights');
    if (pieces.filter((p) => p.bud).length > MOST.buds) bad('too many buds');
    if (pieces.filter((p) => p.shape.kind === 'tractor').length > MOST.tractors) bad('too many tractors');
    if (pieces.filter((p) => p.naps).length > MOST.sleepers) bad('too many sleeping dogs');
    if (pieces.filter((p) => p.wand).length > MOST.wands) bad('too many bubble wands');
    if (pieces.filter((p) => p.dye).length > MOST.dyers) bad('too many paint pots');
    if (pieces.filter((p) => p.skin === 'domino').length > MOST.dominoes) bad('too many dominoes');
    if (pieces.filter((p) => p.cannon).length > MOST.cannons) bad('too many cannons');
    if (pieces.filter((p) => p.planet).length > MOST.planets) bad('too many planets');
    if (pieces.filter((p) => p.cable).length > MOST.cables) bad('too many zip lines');
    if (pieces.filter((p) => p.hangs).length > MOST.gondolas) bad('too many gondolas');
    if (pieces.filter((p) => p.soars).length > MOST.airships) bad('too many hot-air balloons');
    if (pieces.filter((p) => p.whirl).length > MOST.whirls) bad('too many whirlwinds');
    if (pieces.filter((p) => p.silo).length > MOST.silos) bad('too many silos');
    if (pieces.filter((p) => p.key).length > MOST.keys) bad('too many keys');
    if (pieces.filter((p) => p.locked).length > MOST.doors) bad('too many locked doors');
    if (pieces.filter((p) => p.cage).length > MOST.cages) bad('too many cages');
    if (pieces.filter((p) => p.firefly).length > MOST.fireflies) bad('too many fireflies');
    if (pieces.filter((p) => p.blooms).length > MOST.blooms) bad('too many day and night flowers');
    if (pieces.filter((p) => p.jelly).length > MOST.jellies) bad('too many jellies');
    if (pieces.filter((p) => p.walks).length > MOST.walkers) bad('too many sleepwalkers');
    if (pieces.filter((p) => p.bellows).length > MOST.bellows) bad('too many bellows');
    if (pieces.filter((p) => p.inkDrop).length > MOST.inkDrops) bad('too many ink drops');
    if (pieces.filter((p) => p.rival).length > MOST.roosters) bad('too many roosters');
    if (pieces.filter((p) => p.scarecrow).length > MOST.scarecrows) bad('too many scarecrows');
    for (const { id, rival } of pieces) {
      if (rival && !pieces.some((p) => p.id === rival.to && p.id !== id)) bad('a rooster with nowhere to go');
    }
    if (pieces.filter((p) => p.lever).length > MOST.levers) bad('too many levers');
    for (const p of pieces) {
      if (!p.lever) continue;
      if ([...p.lever.to, ...(p.lever.off ?? [])].some((id) => !pieces.some((q) => q.id === id))) bad('a lever for nothing');
      // What it can't move any more it lets go of.
      const to = [...new Set(p.lever.to)].filter((id) => canLever(pieces.find((q) => q.id === id)!));
      const off = to.filter((id) => p.lever!.off?.includes(id) && canStop(pieces.find((q) => q.id === id)!));
      p.lever = { to, ...(off.length ? { off } : {}) };
    }
    for (const p of pieces) {
      if (!p.yoke) continue;
      const { to } = p.yoke;
      const mate = pieces.find((q) => q.id === to && q !== p) ?? bad('a string with one end');
      // One string for each hen, and only to another hen who can move.
      if (!canYoke(mate) || mate.yoke || pieces.some((q) => q !== p && q.yoke?.to === to)) delete p.yoke;
    }
    if (pieces.filter((p) => p.yoke).length > MOST.yokes) bad('too many strings');
    for (const { id, lift } of pieces) {
      if (lift?.to !== undefined && !pieces.some((p) => p.id === lift.to && p.id !== id && p.lift?.to === id)) bad('a rope with one end');
    }
    for (const { id, burrow } of pieces) {
      if (burrow?.to !== undefined && !pieces.some((p) => p.burrow && p.id === burrow.to && p.id !== id)) bad('a burrow to nowhere');
    }
    const zones = list(r.zones, MOST.zones).map((z) => cleanZone(z, used));
    const noDraw = list(r.noDraw, MOST.wire).map(cleanArea);
    const water = list(r.water, MOST.water).map(cleanArea);
    const mud = list(r.mud, MOST.mud).map(cleanArea);
    const upside = list(r.upside, MOST.flip).map(cleanArea);
    const win = list(r.win, MOST.goals).map((c) => cleanCond(c, pieces, zones));
    const lose = list(r.lose, MOST.loses).map((c) => cleanCond(c, pieces, zones));
    if (win.length === 0 && !draft) bad('no goal');
    const par = record(r.par);

    const out: LevelDef = {
      id: levelId(sceneOf(r.id)),
      title: cleanText(r.title, TEXT.title),
      // Never shown for these levels, but every level has one.
      difficulty: 'easy',
      goal: cleanText(r.goal, TEXT.goal),
      hint: cleanText(r.hint, TEXT.hint),
      pieces,
      win,
      hold: num(r.hold, NUM.hold),
      par: { time: num(par.time, NUM.parTime), shapes: num(par.shapes, NUM.parShapes) },
    };
    if (r.inks !== undefined) {
      const inks = list(r.inks, INK_IDS.length).map((i) => INK_IDS.find((k) => k === i) ?? bad('unknown ink'));
      if (inks.length < 2 || new Set(inks).size !== inks.length) bad('not a choice of inks');
      out.inks = inks;
    } else if (r.ink !== undefined) {
      const ink = INK_IDS.find((k) => k === r.ink);
      if (!ink || ink === 'normal') bad('unknown ink');
      else out.ink = ink;
    }
    const inkLimit = maybe(r.inkLimit, NUM.inkLimit);
    if (inkLimit !== undefined) out.inkLimit = inkLimit;
    const pins = maybe(r.pins, NUM.pins);
    if (pins !== undefined) out.pins = pins;
    const erasers = pins === undefined ? maybe(r.erasers, NUM.erasers) : undefined;
    if (erasers !== undefined) out.erasers = erasers;
    if (zones.length) out.zones = zones;
    if (noDraw.length) out.noDraw = noDraw;
    if (water.length) out.water = water;
    if (mud.length) out.mud = mud;
    if (r.dark === true) out.dark = true;
    const season = SEASONS.find((s) => s === r.season);
    if (season) out.season = season;
    if (r.moon === true) out.moon = true;
    if (r.mirror === true) out.mirror = true;
    if (r.flood !== undefined) {
      const f = record(r.flood);
      const after = maybe(f.after, NUM.floodAfter);
      out.flood = { to: num(f.to, NUM.floodTo), speed: num(f.speed, NUM.floodSpeed), ...(after ? { after } : {}) };
    }
    const stamps = list(r.stamps, MOST.stamps).map((s) => STAMPS.find((k) => k === s) ?? bad('unknown stamp'));
    if (stamps.length) {
      out.stamps = stamps;
      // They come ready-made, so there is no ink to run out of.
      delete out.inkLimit;
    }
    if (out.inkLimit === undefined && pieces.some((p) => p.inkDrop)) bad('ink drops, but no end of ink');
    if (r.storm !== undefined) {
      const s = record(r.storm);
      const every = num(s.every, NUM.storm);
      const first = maybe(s.first, NUM.storm);
      out.storm = { every, ...(first && first !== every ? { first } : {}) };
    }
    if (r.daynight !== undefined) {
      const d = record(r.daynight);
      out.daynight = { day: num(d.day, NUM.dayLasts), night: num(d.night, NUM.dayLasts), ...(d.from === 'night' ? { from: 'night' } : {}) };
      // It cannot be night for good as well.
      delete out.dark;
    }
    if (upside.length) out.upside = upside;
    const tilt = maybe(r.tilt, NUM.tip);
    if (tilt) out.tilt = tilt;
    const tune = list(r.tune, MOST.tune).map((id) => pieces.find((p) => p.id === id && p.bell)?.id ?? bad('no such bell'));
    if (tune.length) out.tune = tune;
    const knives = maybe(r.knives, NUM.knives);
    if (knives) out.knives = knives;
    const whistles = maybe(r.whistles, NUM.whistles);
    if (whistles) out.whistles = whistles;
    const hops = maybe(r.hops, NUM.hops);
    if (hops) out.hops = hops;
    const swaps = maybe(r.swaps, NUM.swaps);
    if (swaps) out.swaps = swaps;
    const frosts = maybe(r.frosts, NUM.frosts);
    if (frosts) out.frosts = frosts;
    const scarecrows = maybe(r.scarecrows, NUM.scarecrows);
    if (scarecrows) out.scarecrows = scarecrows;
    const rewinds = maybe(r.rewinds, NUM.rewinds);
    if (rewinds) out.rewinds = rewinds;
    const gusts = maybe(r.gusts, NUM.gusts);
    if (gusts) out.gusts = gusts;
    const clones = maybe(r.clones, NUM.clones);
    if (clones) out.clones = clones;
    const flips = maybe(r.flips, NUM.flips);
    if (flips) out.flips = flips;
    // Each pen once, in the order they are offered in. One pen alone is still a choice made for the player.
    const pens = list(r.pens, PEN_IDS.length).map((pen) => PEN_IDS.find((k) => k === pen) ?? bad('unknown pen'));
    if (new Set(pens).size !== pens.length) bad('a pen twice');
    if (pens.length) out.pens = pens;
    // One board is cut into several, or has a mirror, or shapes that come ready-made, or a piece to put somewhere (see panels.ts).
    if (r.panels !== undefined && !out.mirror && !out.stamps && r.placing === undefined) {
      const panels = record(r.panels);
      if (panels.n !== 2 && panels.n !== 3) bad('two boards or three');
      else out.panels = { n: panels.n, ...(panels.stacked === true && { stacked: true }) };
    }
    const fog = maybe(r.fog, NUM.fog);
    // The one to put somewhere would be lost in it.
    if (fog && r.placing === undefined) out.fog = fog;
    const sketch = list(r.sketch, MOST.sketch).map(cleanLine);
    if (sketch.length) out.sketch = sketch;
    if (r.placing !== undefined) {
      const { piece, star } = record(r.placing);
      out.placing = { piece: pieces.find((p) => p.id === piece && canPlace(p))?.id ?? bad('nothing to put anywhere'), ...cleanArea(r.placing), ...(star !== undefined && { star: vec(star, NUM.x, NUM.y) }) };
    }
    if (lose.length) out.lose = lose;
    const lost = cleanText(r.lost, TEXT.lost);
    if (lost) out.lost = lost;
    const intro = cleanText(r.intro, TEXT.intro);
    if (intro) out.intro = intro;
    return out;
  } catch (e) {
    if (e instanceof Bad) return null;
    throw e;
  }
}
