import type { SectionId } from './levels';
import type { InkId, LevelDef, PieceDef } from './types';

/*
 * Which of the game's mechanics are in a level, worked out from the level itself. The journey goes by this to bring them in
 * one at a time.
 */

export interface Mechanic {
  /** What a player would call it. */
  name: string;
  /** The rows of the barn that teach it. */
  home: SectionId[];
  in: (level: LevelDef) => boolean;
}

const ink = (id: InkId) => (l: LevelDef) => l.ink === id || !!l.inks?.includes(id);
/** Some piece has one of these fields. */
const has = (...fields: Array<keyof PieceDef>) => (l: LevelDef) => l.pieces.some((p) => fields.some((f) => p[f] !== undefined));
const some = (test: (p: PieceDef) => boolean | undefined) => (l: LevelDef) => l.pieces.some(test);
const any = (...tests: Array<Mechanic['in']>) => (l: LevelDef) => tests.some((t) => t(l));

const MECHANICS: Mechanic[] = [
  { name: 'fox', home: ['yard'], in: some((p) => p.shape.kind === 'fox') },
  { name: 'big fox', home: ['yard'], in: has('nerve', 'cunning') },
  { name: 'trampoline', home: ['yard'], in: has('spring') },
  { name: 'fan', home: ['yard'], in: has('wind') },
  { name: 'bouncy ink', home: ['inks'], in: ink('bouncy') },
  { name: 'balloon ink', home: ['inks'], in: ink('balloon') },
  { name: 'ice ink', home: ['inks'], in: ink('ice') },
  { name: 'choice of inks', home: ['mix'], in: (l) => !!l.inks },
  { name: 'ink limit', home: ['thrift'], in: (l) => l.inkLimit !== undefined },
  { name: 'pins', home: ['pins'], in: (l) => l.pins !== undefined },
  { name: 'eggs', home: ['eggs'], in: has('fragile') },
  { name: 'water', home: ['pond'], in: (l) => !!l.water },
  { name: 'rope', home: ['rope'], in: ink('rope') },
  { name: 'magnets', home: ['magnets'], in: has('magnet') },
  { name: 'buttons', home: ['gates'], in: has('button', 'gate') },
  { name: 'crates', home: ['crates'], in: some((p) => p.breaks !== undefined && p.skin !== 'glass') },
  { name: 'burrows', home: ['burrows'], in: has('burrow') },
  { name: 'honey', home: ['honey'], in: ink('honey') },
  { name: 'belts', home: ['belts'], in: has('belt') },
  { name: 'windmills', home: ['mills'], in: has('turn') },
  { name: 'fire', home: ['fire'], in: has('fire', 'burns') },
  { name: 'chicks that follow', home: ['chicks'], in: has('follows') },
  { name: 'eraser', home: ['eraser'], in: (l) => l.erasers !== undefined },
  { name: 'slingshot', home: ['sling'], in: has('sling') },
  { name: 'scissors', home: ['snips'], in: has('snips') },
  { name: 'mud', home: ['snow'], in: (l) => !!l.mud },
  { name: 'snow', home: ['snow'], in: some((p) => p.skin === 'snow' || p.coat === 'snow') },
  { name: 'icy ground', home: ['seasons'], in: some((p) => p.coat === 'ice') },
  { name: 'house on wheels', home: ['cart'], in: some((p) => p.shape.kind === 'cart') },
  { name: 'tall barn', home: ['tall'], in: (l) => l.tall !== undefined },
  { name: 'lifts', home: ['lifts'], in: has('lift') },
  { name: 'moon', home: ['moon'], in: (l) => !!l.moon },
  { name: 'vanishing ink', home: ['vanish'], in: ink('vanish') },
  { name: 'mirror', home: ['mirror'], in: (l) => !!l.mirror },
  { name: 'rockets', home: ['rockets'], in: has('rocket') },
  { name: 'glass', home: ['glass'], in: some((p) => p.breaks !== undefined && p.skin === 'glass') },
  { name: 'thin planks', home: ['glass'], in: has('snaps') },
  { name: 'ice blocks', home: ['glass'], in: has('melts') },
  { name: 'goat', home: ['animals'], in: has('butts') },
  { name: 'crow', home: ['animals'], in: has('drops') },
  { name: 'rising water', home: ['flood'], in: (l) => !!l.flood },
  { name: 'stamps', home: ['stamps'], in: (l) => !!l.stamps },
  { name: 'copper ink', home: ['circuits'], in: any(ink('copper'), has('battery', 'bulb', 'wired')) },
  { name: 'lightning', home: ['storm'], in: any((l) => !!l.storm, has('rod')) },
  { name: 'upside down', home: ['flip'], in: (l) => !!l.upside },
  { name: 'mushrooms', home: ['grow'], in: has('mushroom') },
  { name: 'one-way platform', home: ['oneway'], in: has('oneway') },
  { name: 'turnstile', home: ['oneway'], in: has('ratchet') },
  { name: 'eggs that hatch', home: ['hatch'], in: has('hatches') },
  { name: 'bees', home: ['bees'], in: has('bees') },
  { name: 'mole', home: ['molepig'], in: has('mole') },
  { name: 'pig', home: ['molepig'], in: has('trots') },
  { name: 'tilting', home: ['tilt'], in: (l) => l.tilt !== undefined },
  { name: 'lanterns', home: ['night'], in: any((l) => !!l.dark, has('lamp')) },
  { name: 'vines', home: ['vines'], in: has('vine', 'pours') },
  { name: 'gears', home: ['gears'], in: has('hub') },
  { name: 'elastic ink', home: ['elastic'], in: ink('elastic') },
  { name: 'geysers', home: ['geysers'], in: has('geyser') },
  { name: 'popcorn', home: ['popcorn'], in: has('pops') },
  { name: 'sheepdog', home: ['sheep'], in: has('herds', 'shies') },
  { name: 'bells', home: ['bells'], in: any((l) => !!l.tune, has('bell')) },
  { name: 'scales', home: ['scales'], in: has('scale') },
  { name: 'sunbeams', home: ['beams'], in: has('beam', 'bud') },
  { name: 'tractor', home: ['tractor'], in: some((p) => p.shape.kind === 'tractor') },
  { name: 'sleeping dog', home: ['hush'], in: has('naps') },
  { name: 'bubbles', home: ['bubbles'], in: has('wand') },
  { name: 'paint', home: ['paint'], in: has('dye', 'takes') },
  { name: 'dominoes', home: ['tiles'], in: some((p) => p.skin === 'domino') },
  { name: 'cannon', home: ['cannon'], in: has('cannon') },
  { name: 'little planets', home: ['planets'], in: has('planet') },
  { name: 'zip line', home: ['zip'], in: has('cable', 'hangs') },
  { name: 'hot-air balloon', home: ['hotair'], in: has('soars') },
  { name: 'whirlwind', home: ['whirl'], in: has('whirl') },
  { name: 'grain', home: ['grain'], in: has('silo') },
  { name: 'glider ink', home: ['glide'], in: ink('glider') },
  { name: 'keys and cages', home: ['keys'], in: has('key', 'locked', 'cage') },
  { name: 'day and night', home: ['dusk'], in: any((l) => !!l.daynight, has('firefly', 'blooms')) },
  { name: 'jelly', home: ['jelly'], in: has('jelly') },
  { name: 'sleepwalking hen', home: ['walk'], in: has('walks') },
  { name: 'echo ink', home: ['echo'], in: ink('echo') },
  { name: 'knife', home: ['knife'], in: (l) => l.knives !== undefined },
  { name: 'whistle', home: ['whistle'], in: (l) => l.whistles !== undefined },
  { name: 'bellows', home: ['bellows'], in: has('bellows') },
  { name: 'fog', home: ['fog'], in: (l) => l.fog !== undefined },
  { name: 'ink drops', home: ['drops'], in: has('inkDrop') },
  { name: 'where to start', home: ['place'], in: any((l) => !!l.sketch, (l) => !!l.placing) },
  { name: 'hop', home: ['hop'], in: (l) => l.hops !== undefined },
  { name: 'swap', home: ['swap'], in: (l) => l.swaps !== undefined },
  { name: 'frost', home: ['frost'], in: (l) => l.frosts !== undefined },
  { name: 'scarecrow', home: ['scarecrow'], in: any((l) => l.scarecrows !== undefined, has('scarecrow')) },
  { name: 'magnet ink', home: ['magnetink'], in: ink('magnet') },
  { name: 'growing ink', home: ['sprout'], in: ink('sprout') },
  { name: 'thick and thin pens', home: ['pens'], in: (l) => !!l.pens },
  { name: 'triplets', home: ['triplets'], in: (l) => !!l.panels },
  { name: 'rival rooster', home: ['rival'], in: has('rival') },
  { name: 'parachute', home: ['chute'], in: has('chute') },
  { name: 'portal ink', home: ['portal'], in: ink('portal') },
  { name: 'clay ink', home: ['clay'], in: ink('clay') },
  { name: 'motor ink', home: ['motor'], in: ink('motor') },
  { name: 'rewind', home: ['rewind'], in: (l) => l.rewinds !== undefined },
  { name: 'gust', home: ['gust'], in: (l) => l.gusts !== undefined },
  { name: 'lever', home: ['lever'], in: any(has('lever'), (l) => l.flips !== undefined) },
  { name: 'double', home: ['clone'], in: (l) => l.clones !== undefined },
  { name: 'yoked hens', home: ['yoke'], in: has('yoke') },
  { name: 'hens with a talent', home: ['talent'], in: has('talent') },
];

export const mechanicsOf = (level: LevelDef): Mechanic[] => MECHANICS.filter((m) => m.in(level));

/** For levels played in this order: what is new at each of them. */
export function newAt(levels: LevelDef[]): Mechanic[][] {
  const met = new Set<Mechanic>();
  return levels.map((level) => {
    const fresh = mechanicsOf(level).filter((m) => !met.has(m));
    fresh.forEach((m) => met.add(m));
    return fresh;
  });
}
