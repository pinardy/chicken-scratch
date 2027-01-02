import type { Game } from '../game/engine';
import { describeMotors } from '../game/motorInk';
import { describeRivals } from '../game/rival';
import { cutOf, describePanels } from '../game/panels';
import { describeSprouts } from '../game/sprout';
import { REACH, isIron } from '../game/magnetInk';
import { describeScarecrows } from '../game/scarecrows';
import { describePortals } from '../game/portals';
import { DRY, describeClay } from '../game/clay';
import type { LevelDef } from '../game/types';
import { describeYokes } from '../game/yokes';

/*
 * What the game screen says about the parts that came in together (game/parts.ts), a line each, so that nobody has to touch the screen's own lists.
 * The tools (hop, swap, frost, scarecrow, rewind, gust, lever, double) and the pens say their own in their files under components/.
 */

/** Sentences for the description of the board that a screen reader gets. Anything that isn't a string is left out. */
export function aboutParts(game: Game): Array<string | false | null | undefined | 0> {
  return [
    game.magnetInk && aboutMagnetInk(game), // magnet ink
    game.sprouts && describeSprouts(), // growing ink
    game.panels && describePanels(game.panels.cut), // triplets
    game.rivals && describeRivals(game.rivals, game.level.pieces), // rival rooster
    game.chutes?.describe(), // parachute
    game.scarecrows && describeScarecrows(game.scarecrows), // scarecrows that stand there from the start
    game.portals && describePortals(game.portals), // portal ink
    game.clay && describeClay(game.clay), // clay ink
    game.motors && describeMotors(), // motor ink
    game.yokes && describeYokes(game.yokes), // yoked hens
    game.talents?.describe(), // talents
  ];
}

/** Over the board before the first shape, where the level has no words of its own. The first that has something to say wins. */
export function introOfParts(level: LevelDef): string | undefined {
  return (
    hopIntro(level) ??
    swapIntro(level) ??
    frostIntro(level) ??
    scarecrowIntro(level) ??
    magnetInkIntro(level) ??
    sproutIntro(level) ??
    pensIntro(level) ??
    panelsIntro(level) ??
    rivalIntro(level) ??
    chuteIntro(level) ??
    portalIntro(level) ??
    clayIntro(level) ??
    motorIntro(level) ??
    rewindIntro(level) ??
    gustIntro(level) ??
    leverIntro(level) ??
    cloneIntro(level) ??
    yokeIntro(level) ??
    talentIntro(level)
  );
}

// One each, and each its own: give back a sentence where your part has one to say.
const hopIntro = (level: LevelDef): string | undefined => (level.hops ? 'Nothing moves until your first shape lands. A tap on a hen makes her hop.' : undefined);

const swapIntro = (level: LevelDef): string | undefined => (level.swaps ? 'Nothing moves until you draw something, or two things change places.' : undefined);

const frostIntro = (level: LevelDef): string | undefined =>
  level.frosts && level.water?.length && level.pins === undefined && !level.placing ? 'Nothing moves until your first shape lands, or you freeze a pond.' : undefined;

const scarecrowIntro = (level: LevelDef): string | undefined =>
  level.scarecrows ? 'Scarecrow (X): tap where it is to stand.' : undefined;

const magnetInkIntro = (level: LevelDef): string | undefined =>
  (level.inks ?? [level.ink]).includes('magnet') ? 'Magnet ink pulls iron to your line, and your line to the iron.' : undefined;

function aboutMagnetInk(game: Game): string {
  const iron = game.pieces.filter((p) => isIron(p.def) && p.body.isActive());
  const loose = iron.filter((p) => !p.def.fixed).length;
  const what = iron.length ? `${iron.length === 1 ? 'One thing here is' : `${iron.length} things here are`} iron${loose === iron.length ? '' : loose ? `, ${loose} of them loose` : ', and nailed down'}.` : 'Nothing here is iron.';
  return `Magnet ink pulls iron from up to ${REACH} metres away, harder the longer the line, and the line is pulled to the iron as hard. ${what}`;
}

const sproutIntro = (_level: LevelDef): string | undefined => undefined;

const pensIntro = (_level: LevelDef): string | undefined => undefined;

const panelsIntro = (level: LevelDef): string | undefined => (cutOf(level) && !level.pins ? `One line lands on ${cutOf(level)!.n === 2 ? 'both' : 'all three'} boards. Nothing moves until it does.` : undefined);

const rivalIntro = (level: LevelDef): string | undefined => {
  const n = level.pieces.filter((p) => p.rival).length;
  if (!n) return undefined;
  return n === 1
    ? 'The rooster sets off when your first shape lands. Don\u2019t let him get there first.'
    : 'The roosters set off when your first shape lands. Don\u2019t let one get there first.';
};

const chuteIntro = (level: LevelDef): string | undefined =>
  level.pieces.some((p) => p.chute) ? `The pack is a parachute. Nothing moves until ${level.gusts ? 'the wind blows, or ' : ''}your first shape lands.` : undefined;

const portalIntro = (level: LevelDef): string | undefined =>
  (level.inks ?? [level.ink]).includes('portal') ? 'Portal ink goes in pairs: in at one line, out at the other, the way the arrows point.' : undefined;

const clayIntro = (level: LevelDef): string | undefined =>
  (level.inks ?? [level.ink]).includes('clay') ? `Clay is soft for ${DRY} seconds and sags. Then it is hard.` : undefined;

const motorIntro = (level: LevelDef): string | undefined =>
  level.pins ? undefined : (level.inks ?? [level.ink]).includes('motor') ? 'What you draw in motor ink turns, the way you draw it. Nothing moves until it lands.' : undefined;

const rewindIntro = (level: LevelDef): string | undefined => (level.rewinds ? 'Rewind (B): a tap sends one thing back to where it was.' : undefined);

const gustIntro = (level: LevelDef): string | undefined =>
  level.gusts && level.pins === undefined && !level.placing ? 'Nothing moves until your first shape lands, or the wind blows.' : undefined;

const leverIntro = (level: LevelDef): string | undefined => {
  const n = level.pieces.filter((p) => p.lever).length;
  if (!n) return undefined;
  const what = `Tap ${n === 1 ? 'the lever' : 'a lever'} to flip it, now or later.`;
  return level.pins === undefined ? `${what} Nothing moves until your first shape lands.` : what;
};

const cloneIntro = (level: LevelDef): string | undefined => (level.clones ? 'Nothing moves until you draw something. Doubling can be done before that.' : undefined);

const yokeIntro = (level: LevelDef): string | undefined =>
  level.pieces.some((p) => p.yoke) ? 'Where one goes, the other has to follow.' : undefined;

const talentIntro = (level: LevelDef): string | undefined => {
  const all = new Set(level.pieces.flatMap((p) => p.talent ?? []));
  const said = [all.has('heavy') && 'the barbell breaks what is thin', all.has('feather') && 'the feather goes with the wind', all.has('sticky') && 'honey boots cling for two seconds'].filter(Boolean).join(', ');
  return said ? `${said[0].toUpperCase()}${said.slice(1)}. Nothing moves until your first shape lands.` : undefined;
};
