import type { Game } from '../game/engine';
import { describeRivals } from '../game/rival';
import { cutOf, describePanels } from '../game/panels';
import { describeSprouts } from '../game/sprout';
import { REACH, isIron } from '../game/magnetInk';
import { describeScarecrows } from '../game/scarecrows';
import type { LevelDef } from '../game/types';

/*
 * What the game screen says about the ten that came in together, a line each, so that nobody has to touch the screen's own lists.
 * The tools (hop, swap, frost, scarecrow) and the pens say their own in their files under components/.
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
    chuteIntro(level)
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
  level.pieces.some((p) => p.chute) ? 'The pack is a parachute. Nothing moves until your first shape lands.' : undefined;
