import { CATALOG, KINDS } from '../src/editor/catalog';
import type { Game } from '../src/game/engine';
import { canLever, canStop } from '../src/game/levers';
import { STAMP_IDS, stampLine } from '../src/game/stamps';
import { DRAWN, type InkChoice, type LevelDef, type PieceDef, type Vec } from '../src/game/types';
import { board } from './board';

/**
 * The kinds that the dice pick from. What came later has a place of its own below: one kind more here would make other jumbles of them all,
 * and several tests know theirs.
 */
const THROWN = KINDS.filter((k) => k !== 'lever' && k !== 'yoked');

/** Everything at once, at random, but the same every time. */
export function jumble(seed: number): { level: Partial<LevelDef>; pieces: PieceDef[]; shapes: Array<{ at: number; ink: InkChoice; points: Vec[]; rub?: number }> } {
  let n = seed * 7919 + 1;
  const dice = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const among = <T>(list: readonly T[]) => list[Math.floor(dice() * list.length)];
  const inks: InkChoice[] = ['normal', 'bouncy', 'ice', 'balloon', 'rope', 'honey', 'vanish'];
  const pieces = Array.from({ length: 6 + Math.floor(dice() * 9) }, (_, i): PieceDef => {
    const kind = among(THROWN);
    const p: PieceDef = { ...CATALOG[kind].make(), id: `p${i}`, x: 0.8 + dice() * 8.4, y: 0.6 + dice() * 12 };
    if (p.pivot) p.pivot = [p.x, p.y];
    if (p.gate) p.gate = { to: [p.x, p.y + 2] };
    if (p.drops) p.drops = [dice() * 10, dice() * 13];
    if (kind === 'chick') p.follows = 1.2;
    if (['hay', 'plank', 'basket', 'thin'].includes(kind) && dice() < 0.6) p.burns = 2;
    if (p.fixed && p.shape.kind !== 'fox' && dice() < 0.4) p.angle = Math.floor(dice() * 24) * 15;
    if (['shelf', 'slope'].includes(kind) && dice() < 0.5) p.coat = among(['ice', 'snow'] as const);
    return p;
  });
  // Something to light every rocket with.
  pieces.push(...pieces.filter((p) => p.rocket).map((p): PieceDef => ({ ...CATALOG.fire.make(), id: `${p.id}fire`, x: p.x, y: Math.max(0.2, p.y - 0.85) })));
  // And to wake every hive with.
  pieces.push(...pieces.filter((p) => p.bees).map((p): PieceDef => ({ ...CATALOG.cannonball.make(), id: `${p.id}knock`, x: p.x, y: p.y + 1.6 })));
  // Something to ring every bell with, and a tune for them all.
  const bells = pieces.filter((p) => p.bell);
  bells.forEach((p, i) => (p.bell = 1 + ((3 * i) % 8)));
  pieces.push(...bells.map((p): PieceDef => ({ ...CATALOG.cannonball.make(), id: `${p.id}knock`, x: p.x + 0.1, y: p.y + 1.8 })));
  // And to pop every kernel with, a few of them at once.
  pieces.push(...pieces.filter((p) => p.pops).flatMap((p): PieceDef[] => [
    ...[1, 2, 3].map((i): PieceDef => ({ ...p, id: `${p.id}k${i}`, y: p.y + i * 0.52 })),
    { ...CATALOG.fire.make(), id: `${p.id}fire`, x: p.x, y: Math.max(0.2, p.y - 0.9) },
  ]));
  // A row for every domino to knock over, and one heavy enough to start it.
  pieces.push(...pieces.filter((p) => p.skin === 'domino').flatMap((p): PieceDef[] => [
    ...[1, 2, 3].map((i): PieceDef => ({ ...p, id: `${p.id}d${i}`, x: Math.min(9.7, p.x + i * 0.6) })),
    { ...CATALOG.cannonball.make(), id: `${p.id}knock`, x: Math.max(0.4, p.x - 0.5), y: p.y + 1.2 },
  ]));
  // Somebody to sit on every wand.
  pieces.push(...pieces.filter((p) => p.wand).flatMap((p): PieceDef[] => [
    { ...CATALOG.hen.make(), id: `${p.id}rider`, x: p.x, y: p.y + 0.9 },
    { ...CATALOG.egg.make(), id: `${p.id}egg`, x: p.x + 0.1, y: p.y + 2 },
  ]));
  // A long way to go for every whirlwind, and a hen, a crate and something too heavy on that.
  pieces.push(...pieces.filter((p) => p.whirl).flatMap((p): PieceDef[] => {
    p.whirl = { ...p.whirl!, to: 10 - p.x, speed: 2 };
    return [
      { ...CATALOG.hen.make(), id: `${p.id}light`, x: p.x + 0.2, y: p.y },
      { ...CATALOG.crate.make(), id: `${p.id}crate`, x: 5, y: p.y + 0.5 },
      { ...CATALOG.weight.make(), id: `${p.id}heavy`, x: 10 - p.x, y: p.y },
    ];
  }));
  // Something to eat for every pig.
  pieces.push(...pieces.filter((p) => p.shape.kind === 'pig').map((p): PieceDef => ({ ...CATALOG.corn.make(), id: `${p.id}corn`, x: 10 - p.x, y: p.y })));
  // And water for every pot, from a can that is upside down for as long as it falls.
  pieces.push(...pieces.filter((p) => p.vine).map((p): PieceDef => ({ ...CATALOG.can.make(), id: `${p.id}can`, x: p.x, y: Math.min(13, p.y + 2.5), angle: -120 })));
  // A spotlight under every bud, and one across the board for all that is drawn.
  pieces.push(...pieces.filter((p) => p.bud).map((p): PieceDef => ({ ...CATALOG.spotlight.make(), id: `${p.id}lamp`, x: p.x, y: Math.max(0.4, p.y - 2) })));
  if (seed % 3 === 2) pieces.push({ ...CATALOG.spotlight.make(), id: 'sun', x: 0.5, y: 7, angle: -80 });
  // Every pot of paint has another colour, and two nests in three only want one of them, with a hen right over each.
  pieces.filter((p) => p.dye).forEach((p, i) => (p.dye = 1 + (i % 4)));
  const nests = pieces.filter((p, i) => p.shape.kind === 'cup' && !p.metal && i % 3);
  nests.forEach((p, i) => (p.takes = 1 + ((seed + i) % 4)));
  pieces.push(...nests.map((p): PieceDef => ({ ...CATALOG.hen.make(), id: `${p.id}hen`, x: p.x + 0.1, y: p.y + 1.6 })));
  // Two things for every cannon, one after the other.
  pieces.push(...pieces.filter((p) => p.cannon).flatMap((p): PieceDef[] => {
    const a = ((p.angle ?? 0) * Math.PI) / 180;
    return [0.5, 1.4].map((off, i) => ({ ...CATALOG[i ? 'cannonball' : 'hen'].make(), id: `${p.id}load${i}`, x: p.x + (0.9 + off) * Math.cos(a), y: p.y + (0.9 + off) * Math.sin(a) }));
  }));
  // Something to come down on every pair of bellows, and somebody in front of them.
  pieces.push(...pieces.filter((p) => p.bellows).flatMap((p): PieceDef[] => [
    { ...CATALOG.cannonball.make(), id: `${p.id}knock`, x: p.x, y: p.y + 2 },
    { ...CATALOG.hen.make(), id: `${p.id}blown`, x: Math.min(9.4, p.x + 1.6), y: p.y },
  ]));
  // And a fire under every balloon.
  pieces.push(...pieces.filter((p) => p.soars).map((p): PieceDef => ({ ...CATALOG.fire.make(), id: `${p.id}fire`, x: p.x, y: Math.max(0.2, p.y - 0.9) })));
  // A gondola on every wire, with somebody in it, and something heavy that comes down on them.
  pieces.push(...pieces.filter((p) => p.cable).flatMap((p): PieceDef[] => {
    const top = p.shape.kind === 'box' ? p.y + p.shape.h / 2 : p.y;
    const [x, y] = [p.x + (p.cable!.to[0] - p.x) * 0.4, top + (p.cable!.to[1] - top) * 0.4];
    return [{ ...CATALOG.gondola.make(), id: `${p.id}cart`, x, y: y - 1.5 }, { ...CATALOG.hen.make(), id: `${p.id}rider`, x, y: y - 1.4 }, { ...CATALOG.cannonball.make(), id: `${p.id}knock`, x: x + 0.7, y: y + 1.5 }];
  }));
  const wired = pieces.filter((p) => p.gate || p.belt || p.silo);
  const holes = pieces.filter((p) => p.burrow);
  const lifts = pieces.filter((p) => p.lift);
  for (let i = 1; i < lifts.length; i += 2) [lifts[i - 1].lift!.to, lifts[i].lift!.to] = [lifts[i].id, lifts[i - 1].id];
  for (const p of pieces) {
    if (p.button && wired.length) p.button = { ...p.button, opens: among(wired).id };
    if (p.burrow && holes.length > 1) p.burrow = { to: among(holes.filter((q) => q !== p)).id };
  }
  const shapes = Array.from({ length: 5 }, (_, i) => {
    const start: Vec = [0.5 + dice() * 9, 1 + dice() * 12];
    const points: Vec[] = [start];
    for (let k = Math.floor(dice() * 5); k > 0; k--) points.push([Math.min(9.7, Math.max(0.3, start[0] + (dice() - 0.5) * 5)), Math.min(13.5, Math.max(0.3, start[1] + (dice() - 0.5) * 4))]);
    return { at: i * 0.7, ink: among(inks), points, ...(dice() < 0.5 && { rub: i * 0.7 + 1 + dice() * 3 }) };
  });
  // A tray of ready-made shapes in a few of them, thrown last so that the others stay as they were.
  const stamps = seed % 7 === 6 && Array.from({ length: 5 }, () => among(STAMP_IDS));
  if (stamps) shapes.forEach((s, i) => (s.points = stampLine({ id: stamps[i], at: [1.5 + dice() * 7, 2 + dice() * 10], turn: Math.floor(dice() * 24) * 15 })));
  // Some copper in a few of them, and whatever can need power does.
  if (seed % 4 === 1) {
    for (const s of shapes) if (dice() < 0.6) s.ink = 'copper';
    for (const p of pieces) if ((p.wind || p.magnet || p.gate || p.belt || p.turn) && dice() < 0.7) p.wired = true;
    pieces.push({ ...CATALOG.battery.make(), id: 'power', x: shapes[0].points[0][0], y: Math.max(0.4, shapes[0].points[0][1] - 0.6) });
  }
  // In a few of them a motor and a hub that winds up a gate or needs power, with a wheel drawn on each.
  if (seed % 6 === 5) {
    const at: Vec = [1.5 + dice() * 5, 2 + dice() * 9];
    const opens = pieces.find((p) => p.gate)?.id;
    pieces.push({ ...CATALOG.hub.make(), id: 'motor', x: at[0], y: at[1], hub: { turn: dice() < 0.5 ? 90 : -200 }, wired: seed % 4 === 1 }, { ...CATALOG.hub.make(), id: 'winder', x: at[0] + 2, y: at[1], hub: { turn: 0, ...(opens && { opens }) } });
    if (!stamps) [0, 1].forEach((i) => (shapes[i].points = Array.from({ length: 13 }, (_, k): Vec => [at[0] + 2 * i + (0.7 + 0.3 * dice()) * Math.cos(k * 0.52), at[1] + 0.9 * Math.sin(k * 0.52)])));
  }
  // In a few of them a tractor and a trailer on the ground, with a wheel drawn on an axle of each and a line from one to the other.
  if (seed % 6 === 2) {
    pieces.push({ ...CATALOG.tractor.make(), id: 'tractor', x: 3, y: 0.48, drives: seed % 4 ? -120 : 200 }, { id: 'trailer', shape: { kind: 'tractor', w: 2 }, x: 6.6, y: 0.4, density: 1 });
    const arch = (x: number, r: number) => Array.from({ length: 9 }, (_, k): Vec => [x - r * Math.cos(k * 0.39), 0.2 + r * Math.sin(k * 0.39)]);
    if (!stamps) [arch(3.84, 0.6), arch(5.9, 0.45), [[4.3, 0.6], [5.5, 0.6]] as Vec[]].forEach((points, i) => (shapes[2 + i].points = points));
  }
  // A little planet or two in a few of them, right among the rest.
  if (seed % 6 === 3) {
    pieces.push({ ...CATALOG.planet.make(), id: 'world', x: 3, y: 8, planet: { reach: 3.2, pull: 8 + (seed % 20) } });
    if (seed % 4 === 1) pieces.push({ ...CATALOG.planet.make(), id: 'other', shape: { kind: 'ball', r: 1.4 }, x: 7.2, y: 4, planet: { reach: 3, pull: 20 } });
  }
  const level = { ...(stamps && { stamps }), ...(bells.length && { tune: bells.map((p) => p.id) }), inks: [...inks, 'copper' as const, 'elastic' as const, 'glider' as const, 'echo' as const], erasers: 4, knives: 5, dark: seed % 2 === 0, mirror: seed % 3 === 0, moon: seed % 5 === 0, free: dice() < 0.7, ...(dice() < 0.4 && { water: [{ x: 0, y: 0, w: 10, h: 2.5 }] }), ...(dice() < 0.4 && { mud: [{ x: 2, y: 0, w: 5, h: 1.8 }] }), ...(dice() < 0.3 && { flood: { to: 2 + dice() * 8, speed: 0.4 + dice(), after: 1 } }), ...(dice() < 0.4 && { storm: { every: 2 + dice() * 2 } }), ...(seed % 4 === 1 && { upside: [{ x: 1 + dice() * 5, y: dice() * 5, w: 4, h: 3 + dice() * 5 }, { x: 0, y: 5, w: 4, h: 5 }] }) };
  // Elastic in a few of them, thrown for after all the rest so that that stays as it was.
  if (seed % 5 === 2) for (const s of shapes) if (dice() < 0.6) s.ink = 'elastic';
  // Gliders in a few of them, likewise.
  if (seed % 7 === 4) for (const s of shapes) if (dice() < 0.6) s.ink = 'glider';
  // And echoes.
  if (seed % 7 === 1) for (const s of shapes) if (dice() < 0.7) s.ink = 'echo';
  // A key for every lock, right over it.
  const locks = pieces.filter((p) => p.locked || p.cage);
  locks.forEach((p, i) => (p[p.cage ? 'cage' : 'locked'] = 1 + ((seed + i) % 4)));
  pieces.push(...locks.map((p): PieceDef => ({ ...CATALOG.key.make(), id: `${p.id}key`, key: p.cage ?? p.locked, x: p.x, y: Math.min(13, p.y + 2.2) })));
  // In a few of them day and night take turns, and quickly.
  const daynight = seed % 5 === 3 && { dark: false, daynight: { day: 1 + (seed % 3), night: 1.5, ...(seed % 2 === 1 && { from: 'night' as const }) } };
  // And some of them get tipped, to one side and the other (see tumble).
  // In a few of them somebody is asleep under all that.
  if (seed % 6 === 3) pieces.push({ ...CATALOG.sleeper.make(), id: 'light', x: 5, y: 0.46, naps: 1 });
  // And in a few of them there is little ink, with drops of it here and there and right under what is drawn first.
  const thirsty = seed % 5 === 1 && { inkLimit: 4 };
  if (thirsty) for (let i = 0; i < 5; i++) pieces.push({ ...CATALOG.inkdrop.make(), id: `ink${i}`, x: i ? 0.8 + dice() * 8.4 : shapes[0].points[0][0], y: i ? 0.6 + dice() * 12 : Math.max(0.4, shapes[0].points[0][1] - 0.8) });
  // Lines that are there from the start in a few of them: a loose one, one on a pin and one on two (see placing.test.ts for a hen to put somewhere).
  const sketch = seed % 7 === 1 && [{ points: [[1, 11], [4, 11.5]] }, { points: [[4, 7], [8, 7.4]], held: 'middle', ink: 'bouncy' }, { points: [[0.5, 4], [3, 3.2]], held: 'ends' }] satisfies LevelDef['sketch'];
  // The ten that came in together, thrown after all the rest so that that stays as it was. Each has a place of its own, under its name:
  // what it wants of the level goes into `more`, and pieces are pushed as above.
  const more: Partial<LevelDef> = {};
  // ---- hop
  // In one in seven of them the hens are told to hop, one after the other, whatever they are up to.
  if (seed % 7 === 4) more.hops = 9;

  // ---- swap
  if (seed % 3 !== 1) more.swaps = 9;

  // ---- frost
  // Frost in a few of them, for whatever water there is or comes up.
  if (seed % 3 === 1) more.frosts = 9;

  // ---- scarecrow
  if (seed % 4 === 2) more.scarecrows = 2;

  // ---- magnet ink
  // Magnet ink in a few of them, among whatever iron there happens to be, and a weight that is nailed up for it to hang on to.
  more.inks = [...(more.inks ?? level.inks), 'magnet'];
  if (seed % 7 === 5) {
    for (const s of shapes) if (dice() < 0.6) s.ink = 'magnet';
    pieces.push({ ...CATALOG.weight.make(), id: 'anvil', x: 5, y: 9, fixed: true }, { ...CATALOG.cannonball.make(), id: 'shot', x: 4.2, y: 11 }, { ...CATALOG.key.make(), id: 'latchkey', x: 6.5, y: 7 });
  }

  // ---- growing ink
  if (seed % 7 === 5) {
    more.inks = [...(more.inks ?? level.inks), 'sprout'];
    shapes.forEach((s, i) => (seed + i) % 3 && (s.ink = 'sprout'));
  }

  // ---- pens
  // All three in some of them, and the thin one alone in a few: everything drawn there can snap.
  if (seed % 6 === 2) more.pens = seed % 4 === 0 ? ['thin'] : ['normal', 'thin', 'thick'];

  // ---- triplets
  if (seed % 8 === 5) more.panels = { n: seed % 16 === 5 ? 2 : 3, stacked: seed % 3 === 1 };

  // ---- rival rooster
  // Somewhere to go for every rooster: whatever comes after him in the list. No dice, so that nothing else changes.
  pieces.forEach((p, i) => p.rival && (p.rival = { speed: 0.6 + (seed % 5) * 0.4, to: pieces[(i + 1) % pieces.length].id }));

  // ---- parachute
  // In a few of them most of what is loose has a parachute.
  if (seed % 11 === 7) for (const p of pieces) if (!p.fixed && !p.pivot && (p.shape.kind === 'ball' || p.shape.kind === 'box') && dice() < 0.7) p.chute = true;

  // ---- portal ink
  // In a few of them there is portal ink as well. What is drawn in it is further down.
  if (seed % 4 === 3) more.inks = [...(more.inks ?? level.inks), 'portal'];

  // ---- clay ink
  // Most of what is drawn in some of them, whatever it lands on.
  if (seed % 7 === 2) {
    more.inks = [...(more.inks ?? level.inks), 'clay'];
    shapes.forEach((s, i) => (seed + i) % 4 && (s.ink = 'clay'));
  }

  // ---- motor ink
  // In a few of them every other shape is a motor.
  if (seed % 9 === 4) {
    more.inks = [...(more.inks ?? level.inks), 'motor'];
    shapes.forEach((s, i) => (seed + i) % 2 === 0 && (s.ink = 'motor'));
  }

  // ---- rewind
  if (seed % 5 === 3) more.rewinds = 9;

  // ---- gust
  if (seed % 7 === 2) more.gusts = 9;

  // ---- lever
  // In one in five of them, two levers at the top for whatever they can move.
  if (seed % 5 === 3) {
    const able = pieces.filter(canLever).map((p) => p.id);
    for (const k of [0, 1]) pieces.push({ ...CATALOG.lever.make(), id: `lever${k}`, x: 1 + 8 * k, y: 13.3, lever: { to: able.filter((_, i) => i % 3 !== k).slice(0, 6), off: pieces.filter((p, i) => i % 2 === k && canStop(p)).map((p) => p.id) } });
  }

  // ---- double
  if (seed % 9 === 4) more.clones = 9;

  // ---- yoked hens
  // In a few of them two hens are thrown in on one string, which may be slack, tight or over the top of everything. No dice, as above.
  if (seed % 5 === 3) {
    const at = (k: number, of: number) => ((seed * k) % of) / of;
    const mates = [0, 1].map((i): PieceDef => ({ ...CATALOG.hen.make(), id: `mate${i}`, x: 1 + 8 * at(7 + 4 * i, 23), y: 3 + 9 * at(5 + 8 * i, 19) }));
    mates[0].yoke = { to: 'mate1', length: 1 + 7 * at(3, 17), ...(seed % 2 === 1 && { over: true }) };
    pieces.push(...mates);
  }

  // ---- talents
  // In a few of them every hen can do something, each another thing.
  if (seed % 13 === 6) pieces.filter((p) => p.skin === 'hen' && p.shape.kind === 'ball').forEach((p, i) => (p.talent = (['sticky', 'heavy', 'feather'] as const)[(seed + i) % 3]));

  return { level: { ...level, ...more, ...thirsty, ...(sketch && { sketch }), ...daynight, ...(seed % 5 === 1 && { whistles: 9 }), ...(seed % 4 === 1 && { tilt: 10 + (seed % 31) }) }, pieces, shapes };
}

/** Play a jumble for this long, and say how it all ended up. */
export function tumble(seed: number, seconds: number): string {
  const { level, pieces, shapes } = jumble(seed);
  const g = board(pieces, level);
  const drawn = new Map<number, Game['drawn'][number]>();
  for (let i = 0; i < seconds * 60; i++) {
    shapes.forEach(({ at, ink, points, rub }, k) => {
      if (i === Math.round(at * 60)) {
        g.inkPick = ink;
        if (g.drawShape(points)) drawn.set(k, g.drawn[g.drawn.length - 1]);
      }
      if (rub !== undefined && i === Math.round(rub * 60) && drawn.has(k)) g.rubOut(drawn.get(k)!);
    });
    // Now and then every slingshot goes off, whatever happens to lie in it.
    if (i % 90 === 45) g.slings?.slings.forEach(({ at: [x, y] }, sling) => g.shoot({ sling, to: [x + (i % 4) - 1.5, y - 1.5] }));
    // The knife goes right across the board, up one way and down the other.
    if (i % 110 === 70) g.cut([0, 2 + ((i + 3 * seed) % 9)], [10, 2 + ((5 * i + seed) % 9)]);
    // No two seeds at the same moments, and now and then not all the way.
    if (level.tilt && i % (50 + (seed % 23)) === 0) g.tip(((i % 3) - 1) * level.tilt * (i % 5 ? 1 : 0.4));
    // In a few of them somebody whistles at one thing after another, and at some of them twice.
    if (g.whistles && i % 37 === 20) {
      const { x, y } = [...g.pieces, ...g.drawn][(i * 7) % (g.pieces.length + g.drawn.length)].body.getPosition();
      g.whistle([x, y]);
    }
    // What the player does with the parts that came in together, each in a place of its own.
    // ---- hop
    if (g.hops && i % 41 === 30) {
      const hens = [...g.hops.hoppers()];
      const to = hens[i % (hens.length || 1)]?.body.getPosition();
      if (to) g.hop([to.x, to.y]);
    }

    // ---- swap
    // In most of them two things change places now and then, whatever and wherever they are. Many of those can't, which is tried as well.
    if (g.swaps && i % 29 === 11) {
      const [a, b] = [g.pieces[(i * 5 + seed) % g.pieces.length].body.getPosition(), g.pieces[(i * 11 + 3) % g.pieces.length].body.getPosition()];
      g.swap([a.x, a.y], [b.x, b.y]);
    }

    // ---- frost
    // Now and then a pond is tapped: it freezes over, and a tap sooner than it takes to thaw lets it go again.
    if (g.frosts && i % 61 === 33) {
      const ponds = g.pond?.water ?? [];
      const r = ponds[(i + seed) % (ponds.length || 1)];
      if (r) g.frost([r.x + (((i * 7 + seed) % 10) / 10) * r.w, r.y + r.h - 0.05]);
    }

    // ---- scarecrow
    if (g.scarecrows?.left && i % 53 === 31) g.scare([1 + ((3 * i + seed) % 8), 1 + ((i + 5 * seed) % 11)]);

    // ---- magnet ink

    // ---- growing ink

    // ---- pens
    // Another pen every little while, so that the shapes of one jumble are not all of one width.
    if (level.pens && i % 7 === 0) g.penPick = level.pens[((i / 7) + seed) % level.pens.length];

    // ---- triplets

    // ---- rival rooster

    // ---- parachute

    // ---- portal ink
    // A line under something or other every second, level and upright by turns, so that there are ever more pairs. One in five is rubbed out.
    if (g.portals && i % 60 === 25) {
      const { x, y } = g.pieces[(i + seed) % g.pieces.length].body.getPosition();
      const [cx, cy] = [Math.max(1.5, Math.min(8.5, x)), Math.max(1.5, Math.min(12.5, y - 0.8))];
      const pick = g.inkPick;
      g.inkPick = 'portal';
      g.drawShape(i % 120 === 25 ? [[cx - 1, cy], [cx + 1, cy]] : [[cx, cy + 1], [cx, cy - 1]]);
      g.inkPick = pick;
      if (i % 300 === 265 && g.portals.lines.length) g.rubOut(g.portals.lines[0].shape);
    }

    // ---- clay ink

    // ---- motor ink

    // ---- rewind
    // In a few of them one thing after another goes back, whatever became of it meanwhile, and now and then a line.
    if (g.rewinds && i % 43 === 17) {
      const all = [...g.pieces, ...g.drawn.filter((d) => !d.gone)];
      const { x, y } = all[(i * 3 + seed) % all.length].body.getWorldCenter();
      g.rewind([x, y]);
    }

    // ---- gust
    // Every second or so the wind blows some way or other, at one thing after another.
    if (g.gusts && i % 47 === 26) {
      const { x, y } = g.pieces[(i * 3 + seed) % g.pieces.length].body.getPosition();
      g.gust([x, y], [x + Math.cos(i + seed), y + Math.sin(i + seed)]);
    }

    // ---- lever
    if (g.levers && i % 31 === 17) g.flip([i % 2 ? 1 : 9, 13.3]);

    // ---- double
    // Something or other is doubled now and then, on any side of it, whether that can be done or not.
    if (g.clones?.left && i % 31 === 17) {
      const all = [...g.pieces, ...g.drawn];
      const { x, y } = all[(i * 7 + seed) % all.length].body.getPosition();
      g.clone([x + (((i + seed) % 3) - 1) * 0.3, y + (((i * 3 + seed) % 5) - 2) * 0.15]);
    }

    // ---- yoked hens

    // ---- talents

    g.step();
    g.check({ type: 'touch', a: DRAWN, b: 'floor' });
    for (const { body } of [...g.pieces, ...g.drawn, ...beams(g), ...grains(g)]) {
      const p = body.getPosition();
      if (!Number.isFinite(p.x + p.y + body.getAngle())) throw new Error(`lost its way at ${i}`);
    }
  }
  return [...g.pieces, ...g.drawn, ...beams(g), ...grains(g)].map(({ body }) => `${body.getPosition().x},${body.getPosition().y},${body.getAngle()}`).join(' ') + g.status + g.time;
}

/** The beams and pans of every pair of scales, and the boards of bellows, which are no pieces. */
const beams = (g: Game) => [...(g.scales?.scales ?? []).flatMap((s) => [s.beam, s.pans[0].body, s.pans[1].body]), ...(g.bellows?.pairs ?? []).map((p) => p.top)].map((body) => ({ body }));

const grains = (g: Game) => g.silos?.grains ?? [];
