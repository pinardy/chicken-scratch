import { LEVELS } from '../levels';
import type { LevelDef } from '../types';
import { noteOf, twisted, type Twist } from './twist';

export interface DailyRow {
  /** The level it is made from. */
  base: string;
  twist: Twist;
  /** Star thresholds: seconds and shapes. */
  par: [time: number, shapes: number];
  /** For where the level's own hint no longer helps. */
  hint?: string;
}

/**
 * One row a day, Monday first: a gentle one to begin the week, and the tougher ones at the weekend. The solutions are in
 * solutions/daily.ts, by row number, and the tests play them all.
 *
 * Only ever add whole weeks at the end. The row for a day is its number in this list, so moving one would change the
 * puzzle on days that people have already played. A level can't change much once it is in here: its daily has to stay solvable.
 */
export const ROWS: DailyRow[] = [
  { base: 'barnyard-hat-trick', twist: { mirror: true }, par: [6, 1] },
  { base: 'meet-up', twist: { wire: { x: 0, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'Only one end of the beam is free, but it makes no difference which end goes down.' },
  { base: 'gates-barn-door', twist: { ink: 'ice' }, par: [15, 1], hint: 'Stand a line against the bale, leaning on it. Ice shoves the bale off and then slides off the button itself.' },
  { base: 'tip-in', twist: { egg: true }, par: [7, 1], hint: 'Tip the beam gently. A light line on the basket side lets the egg roll, where a heavy one throws it off.' },
  { base: 'guard', twist: { ink: 'balloon' }, par: [9, 1], hint: 'Let a balloon rise past the end of the shelf. It stays there as a wall for the bale.' },
  { base: 'reach', twist: { wire: { x: 5, y: 0, w: 5, h: 14 }, mirror: true }, par: [6, 1], hint: 'The corn sticks out of the wire a little. A tall, narrow triangle on a wide foot can stand right beside it.' },
  { base: 'gates-open-sesame', twist: { dots: true }, par: [9, 4], hint: 'The button only feels weight. Pile up dots on it until it goes down.' },
  { base: 'egg-brake-fast', twist: { mirror: true }, par: [7, 1] },
  { base: 'rope-rug', twist: { ink: 'bouncy' }, par: [5, 1], hint: 'You can’t pull the plank from here, but you can push it. Drop a vee on the peg so that it tips over against the plank.' },
  { base: 'crate-knees', twist: { egg: true }, par: [7, 1], hint: 'Hit the plank right above the crate. The egg can ride it down.' },
  { base: 'egg-touchdown', twist: { wire: { x: 0, y: 0, w: 10, h: 5 } }, par: [8, 1], hint: 'You can’t reach the slope, but you can soften the landing. A low, wide roof behind the post catches the egg on its side.' },
  { base: 'catch', twist: { inkLimit: 4 }, par: [9, 1], hint: 'There isn’t enough ink for a basket. One line is enough for her to land on, if it leans against the wall.' },
  { base: 'egg-over-easy', twist: { ink: 'ice', mirror: true }, par: [9, 1], hint: 'Ice doesn’t soften a fall, but it can turn one into a slide. Draw a dish on the floor for the egg to slide around in.' },
  { base: 'outweigh', twist: { wire: { x: 0, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'The empty end is behind the wire, but a tall scribble beside it can topple over that way.' },
  { base: 'crate-cellar', twist: { mirror: true }, par: [5, 1] },
  { base: 'yard-spring-corn', twist: { inkLimit: 0.4 }, par: [4, 1], hint: 'The trampoline throws everything to the same height, however little ink there is in it.' },
  { base: 'ink-slippery-slope', twist: { dots: true }, par: [8, 1], hint: 'An icy dot slides just as well as an icy line. Drop one on the slope.' },
  { base: 'first-drop', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [5, 1], hint: 'The basket sticks out of the wire a little. Something tiny, drawn right beside the wire, still drops in.' },
  { base: 'topple', twist: { ink: 'bouncy' }, par: [5, 1], hint: 'Drop a long line from high up, with most of it over one side of the post. As it tips off, it takes the bale along.' },
  { base: 'ink-spring-chicken', twist: { ink: 'balloon', mirror: true }, par: [10, 1], hint: 'A wide balloon rises to meet her and carries her over. Start it low, on her side of the fence.' },
  { base: 'nudge', twist: { ink: 'rope' }, par: [11, 1], hint: 'Rope is floppy, but it still weighs something. Drop it on one side of her, and she rolls off to the other.' },
  { base: 'ink-hay-ride', twist: { mirror: true }, par: [7, 1] },
  { base: 'yard-windbreak', twist: { wire: { x: 0, y: 0, w: 5, h: 14 } }, par: [9, 1], hint: 'You can’t get between her and the fan. Stand a tall line close behind her instead, so that she can’t be blown along.' },
  { base: 'crate-expectations', twist: { egg: true }, par: [6, 1], hint: 'The crate needs a bang and the egg can’t take one. Drop something wide right on the crate, point first and well clear of the egg.' },
  { base: 'pin-swing', twist: { ink: 'balloon' }, par: [7, 1], hint: 'A balloon swings upwards. Pin it near its top end, and the rest will come up from below.' },
  { base: 'magnet-lift', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'The raised end is fenced off, but a long line can slide across the top of the magnet and land there.' },
  { base: 'mix-hop-and-stop', twist: { inkLimit: 3.5, mirror: true }, par: [14, 2], hint: 'There is ink for a small corner on the shelf and a short mat on the floor. Put the mat right where she lands.' },
  { base: 'thrift-featherweight', twist: { dots: true }, par: [6, 2], hint: 'Every dot weighs a little. Drop a few together over the raised end of the beam.' },
  { base: 'magnet-uphill', twist: { mirror: true }, par: [7, 1] },
  { base: 'meet-up', twist: { ink: 'balloon' }, par: [7, 1], hint: 'A balloon under one end of the beam lifts it, and they roll together.' },
  { base: 'roof', twist: { wire: { x: 0, y: 0, w: 10, h: 5 } }, par: [9, 1], hint: 'They only have to stay up for five seconds. Lay something long across the two of them to slow them down.' },
  { base: 'hands-off', twist: { inkLimit: 1.4 }, par: [5, 1], hint: 'A short line slides down the ramp as well as a long one.' },
  { base: 'brake', twist: { ink: 'bouncy' }, par: [10, 1], hint: 'A bridge with a hook at the end still does it. She bounces off the hook, but she rolls back down into the corner.' },
  { base: 'magnet-shove', twist: { ink: 'balloon', mirror: true }, par: [9, 1], hint: 'Lay a long balloon from the ledge to the wall. It is right in the way of the bucket.' },
  { base: 'reach', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [6, 1], hint: 'The corn sticks out of the wire a little. A tall, narrow triangle on a wide foot can stand right beside it.' },
  { base: 'mix-ice-breaker', twist: { mirror: true }, par: [13, 2] },
  { base: 'ink-up-and-in', twist: { inkLimit: 1.6 }, par: [5, 1], hint: 'A short balloon floats as well as a long one. Start it right under the opening.' },
  { base: 'off-the-shelf', twist: { ink: 'rope' }, par: [7, 1], hint: 'Hang a loop of rope over her. As it slides off the edge, it takes her along.' },
  { base: 'spill', twist: { ink: 'bouncy' }, par: [8, 1], hint: 'Drop a long line into the basket, leaning on its rim, so that it pulls the basket over that way.' },
  { base: 'guard', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [9, 1], hint: 'The hay bale is safe if the hen never gets to it. Something short that lands in front of her is enough to stop her.' },
  { base: 'yard-fox-in-a-box', twist: { inkLimit: 2.4, mirror: true }, par: [13, 1], hint: 'There is only enough ink for a roof with one leg. The fox himself can hold up the other side.' },
  { base: 'egg-over-easy', twist: { ink: 'ice' }, par: [9, 1], hint: 'Ice doesn’t soften a fall, but it can turn one into a slide. Draw a dish on the floor for the egg to slide around in.' },
  { base: 'thrift-leg-up', twist: { mirror: true }, par: [6, 1] },
  { base: 'magnet-kick', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [7, 1], hint: 'Part of the bucket is still within reach. Stand one long line in it, close to the post, and it gets too heavy to hang on.' },
  { base: 'rope-tether', twist: { ink: 'balloon' }, par: [6, 1], hint: 'A balloon can carry her. Make it a wide vee right under her, so that she can’t roll off.' },
  { base: 'crate-knees', twist: { inkLimit: 2.5 }, par: [7, 1], hint: 'Less ink needs more height. Drop a line from near the top, right above the crate.' },
  { base: 'bale-stack', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'Only one side of the post is free. Stand a long line there on its end, leaning a little towards the bales, and let it fall.' },
  { base: 'nudge', twist: { ink: 'rope', mirror: true }, par: [11, 1], hint: 'Rope is floppy, but it still weighs something. Drop it on one side of her, and she rolls off to the other.' },
  { base: 'outweigh', twist: { ink: 'balloon' }, par: [6, 1], hint: 'Lift the bale from below. A balloon with a flat top keeps its place under the beam.' },
  { base: 'timber', twist: { mirror: true }, par: [5, 1] },
  { base: 'egg-going-down', twist: { wire: { x: 0, y: 7, w: 10, h: 7 } }, par: [5, 1], hint: 'Let a balloon wait below the shaft. On a slant, it catches the egg gently and lets it roll off.' },
  { base: 'delivery', twist: { egg: true }, par: [5, 1], hint: 'An egg can’t take a hard kick. Send something down the slope that is just heavy enough to throw it over the line.' },
  { base: 'egg-bodyguard', twist: { dots: true }, par: [10, 1], hint: 'The hen may bump into the egg, just not hard. A dot in her way is enough to slow her down.' },
  { base: 'slide-home', twist: { wire: { x: 0, y: 0, w: 10, h: 7 } }, par: [9, 1], hint: 'What you drop on her shelf slides off before she does. A wide vee ends up below as a ramp into the basket.' },
  { base: 'gates-barn-door', twist: { ink: 'rope', mirror: true }, par: [15, 1], hint: 'Drape a rope over the hay bale, hanging down on one side. It pulls the bale off the button.' },
  { base: 'crate-expectations', twist: { inkLimit: 1.9 }, par: [7, 1], hint: 'What counts is weight times drop. With little ink, start as high as you can.' },
  { base: 'gates-dont-push', twist: { mirror: true }, par: [11, 1] },
  { base: 'three-bales', twist: { wire: { x: 0, y: 0, w: 10, h: 7 } }, par: [10, 1], hint: 'Only the top is within reach. A long line on a slant slides off to one side and takes all three along.' },
  { base: 'tip-in', twist: { ink: 'balloon' }, par: [6, 1], hint: 'You can’t weigh the basket side down, but you can lift the other side.' },
  { base: 'yard-windbreak', twist: { inkLimit: 4.5 }, par: [9, 1], hint: 'There isn’t enough ink for a proper wall. A single line behind her still keeps her from being blown along.' },
  { base: 'barnyard-lid', twist: { wire: { x: 0, y: 0, w: 5, h: 14 } }, par: [7, 1], hint: 'A long line, dropped upright, still smashes the crate. Keep it close to the wall that isn’t fenced off, out of the way of the wind.' },
  { base: 'magnet-lift', twist: { inkLimit: 4.5, mirror: true }, par: [7, 1], hint: 'A little weight on the raised end of the beam is enough. The magnet does the rest.' },
  { base: 'mix-hop-and-stop', twist: { ink: 'bouncy' }, par: [15, 2], hint: 'A bouncy mat on the floor sends her up to the shelf. A bouncy corner stops her there too, as long as she comes down into the crook of it.' },
  { base: 'yard-good-fences', twist: { mirror: true }, par: [12, 1] },
  { base: 'egg-touchdown', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [10, 1], hint: 'Slow it down before the edge. A line lying across the slope makes for a gentler ride.' },
  { base: 'ink-spring-chicken', twist: { ink: 'balloon' }, par: [10, 1], hint: 'A wide balloon rises to meet her and carries her over. Start it low, on her side of the fence.' },
  { base: 'yard-updraft', twist: { inkLimit: 1.4 }, par: [11, 1], hint: 'A tap from above is enough to set her rolling towards the wind.' },
  { base: 'thrift-featherweight', twist: { ink: 'rope' }, par: [6, 1], hint: 'Rope weighs as much as plain ink. Drop some over the raised end of the beam.' },
  { base: 'topple', twist: { ink: 'bouncy', mirror: true }, par: [5, 1], hint: 'Drop a long line from high up, with most of it over one side of the post. As it tips off, it takes the bale along.' },
  { base: 'pond-ballast', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'Fill the half of the basket that you can reach. It goes down all the same.' },
  { base: 'thrift-doorstop', twist: { mirror: true }, par: [10, 1] },
  { base: 'yard-fox-in-a-box', twist: { inkLimit: 2.4 }, par: [13, 1], hint: 'There is only enough ink for a roof with one leg. The fox himself can hold up the other side.' },
  { base: 'thrift-chicken-feed', twist: { wire: { x: 0, y: 0, w: 10, h: 5 } }, par: [5, 3], hint: 'It all falls straight down. Draw three short dashes, one right above each basket.' },
  { base: 'nudge', twist: { ink: 'ice' }, par: [11, 1], hint: 'Ice gives her a push too. Drop a short piece on a slant, so that it lands on one side of her.' },
  { base: 'egg-over-easy', twist: { dots: true }, par: [9, 1], hint: 'One springy dot is enough, if it lies right where the egg comes down.' },
  { base: 'ink-hen-pong', twist: { ink: 'normal', mirror: true }, par: [8, 1], hint: 'She won’t bounce back today. A long, folded line slides off her perch before she does, and leads her back underneath it.' },
  { base: 'gates-open-sesame', twist: { wire: { x: 0, y: 0, w: 5, h: 14 }, mirror: true }, par: [14, 1], hint: 'The button is behind the wire, but a tall line outside it can fall across.' },
  { base: 'liftoff', twist: { mirror: true }, par: [4, 1] },
  { base: 'hole-in-one', twist: { inkLimit: 2.5 }, par: [10, 1], hint: 'A short line does it as well. Drop it on her back, a little to the side she comes from.' },
  { base: 'crate-easy-does-it', twist: { ink: 'rope' }, par: [6, 1], hint: 'Rope lands bit by bit, so it hits softly. Give it a good height, but no more than one crate’s worth.' },
  { base: 'egg-bodyguard', twist: { wire: { x: 0, y: 0, w: 10, h: 5 } }, par: [10, 1], hint: 'What you draw can fall past the wire. Drop a line where it comes down in front of the egg.' },
  { base: 'catch', twist: { ink: 'balloon' }, par: [9, 1], hint: 'A wide balloon comes up to meet her. A dip in the middle keeps her on it.' },
  { base: 'magnet-kick', twist: { inkLimit: 4, mirror: true }, par: [7, 1], hint: 'Half the ink can still knock it down. Drop a line from as high as you can, so that it catches the rim of the bucket.' },
  { base: 'brake', twist: { ink: 'ice' }, par: [9, 1], hint: 'She crosses ice in no time, so the stop at the far end has to be tall.' },
  { base: 'rope-trapeze', twist: { mirror: true }, par: [4, 1] },
  { base: 'slide-home', twist: { wire: { x: 5, y: 0, w: 5, h: 14 } }, par: [8, 1], hint: 'Let a long line slide off the end of her shelf, before she does. It lands as a ramp into the basket.' },
  { base: 'pin-hang', twist: { dots: true }, par: [6, 1], hint: 'A dot right on the corn will do. Pin it there before you let go.' },
  { base: 'crate-expectations', twist: { ink: 'bouncy' }, par: [8, 1], hint: 'Springy things hit half as hard, so the crate takes a longer line, dropped from high up.' },
  { base: 'guard', twist: { wire: { x: 0, y: 5, w: 10, h: 9 } }, par: [9, 1], hint: 'The bale may slip, as long as it lands on something. Lean a line against the wall, just past the end of its shelf.' },
  { base: 'tip-in', twist: { ink: 'balloon', mirror: true }, par: [6, 1], hint: 'You can’t weigh the basket side down, but you can lift the other side.' },
  { base: 'gates-warm-seat', twist: { inkLimit: 4 }, par: [9, 1], hint: 'Something has to stay on the button when she leaves. A small, tight scribble is heavy enough, and it can push her off as well.' },
  { base: 'mix-lid', twist: { mirror: true }, par: [8, 2] },
  { base: 'yard-windbreak', twist: { wire: { x: 0, y: 0, w: 10, h: 7 } }, par: [9, 1], hint: 'Reach in from above. A long line that comes down across the fan and the hen holds her where she is.' },
  { base: 'rope-rug', twist: { ink: 'normal' }, par: [5, 1], hint: 'No rope today, so push the plank instead. Something big and heavy that comes down on one end of it sends it flying.' },
  { base: 'magnet-shove', twist: { ink: 'balloon' }, par: [9, 1], hint: 'Lay a long balloon from the ledge to the wall. It is right in the way of the bucket.' },
  { base: 'mix-hop-and-stop', twist: { inkLimit: 3.5 }, par: [14, 2], hint: 'There is ink for a small corner on the shelf and a short mat on the floor. Put the mat right where she lands.' },
  { base: 'thrift-chicken-feed', twist: { wire: { x: 0, y: 0, w: 10, h: 5 }, mirror: true }, par: [5, 3], hint: 'It all falls straight down. Draw three short dashes, one right above each basket.' },
  { base: 'gates-barn-door', twist: { ink: 'rope' }, par: [15, 1], hint: 'Drape a rope over the hay bale, hanging down on one side. It pulls the bale off the button.' },
  { base: 'dominoes', twist: { mirror: true }, par: [5, 1] },
  { base: 'magnet-lift', twist: { inkLimit: 4.5 }, par: [7, 1], hint: 'A little weight on the raised end of the beam is enough. The magnet does the rest.' },
  { base: 'gates-open-sesame', twist: { wire: { x: 0, y: 0, w: 5, h: 14 } }, par: [14, 1], hint: 'The button is behind the wire, but a tall line outside it can fall across.' },
  { base: 'outweigh', twist: { ink: 'bouncy' }, par: [6, 1], hint: 'Stand a line near the middle of the beam, leaning towards the empty end, so that it topples that way.' },
  { base: 'yard-updraft', twist: { ink: 'rope' }, par: [14, 1], hint: 'Rope can push as well, when it lands on her. Drop a short piece on her back.' },
  { base: 'pond-ballast', twist: { wire: { x: 5, y: 0, w: 5, h: 14 }, mirror: true }, par: [8, 1], hint: 'Fill the half of the basket that you can reach. It goes down all the same.' },
  { base: 'crate-knees', twist: { inkLimit: 2.5, mirror: true }, par: [7, 1], hint: 'Less ink needs more height. Drop a line from near the top, right above the crate.' },
  { base: 'twins', twist: { mirror: true }, par: [6, 1] },
  { base: 'gates-lift', twist: { wire: { x: 0, y: 0, w: 10, h: 5 } }, par: [11, 1], hint: 'The button lies between two posts. A wide vee, point first, reaches down to it.' },
  { base: 'hole-in-one', twist: { ink: 'bouncy' }, par: [9, 1], hint: 'Let a line just brush past her. She sets off slowly, and slow is what drops her into the basket.' },
  { base: 'magnet-kick', twist: { inkLimit: 4 }, par: [7, 1], hint: 'Half the ink can still knock it down. Drop a line from as high as you can, so that it catches the rim of the bucket.' },
  { base: 'brake', twist: { wire: { x: 0, y: 0, w: 10, h: 7 } }, par: [10, 1], hint: 'Drop the bridge in from above. Fold the line back at its far end, so that it lands with a stop on it.' },
  { base: 'rope-tether', twist: { ink: 'balloon', mirror: true }, par: [6, 1], hint: 'A balloon can carry her. Make it a wide vee right under her, so that she can’t roll off.' },
  { base: 'crate-expectations', twist: { ink: 'rope' }, par: [8, 1], hint: 'A rope lands softly unless it is bunched up. Crumple one, and drop it on the crate from high up.' },
  { base: 'barnyard-bubble-wrap', twist: { mirror: true }, par: [13, 1] },
  { base: 'thrift-featherweight', twist: { wire: { x: 0, y: 0, w: 10, h: 6 } }, par: [6, 1], hint: 'It makes no difference how high above the beam the ink starts. Drop it over the raised end.' },
  { base: 'ink-hen-pong', twist: { ink: 'normal' }, par: [8, 1], hint: 'She won’t bounce back today. A long, folded line slides off her perch before she does, and leads her back underneath it.' },
  { base: 'slide-home', twist: { ink: 'balloon' }, par: [9, 1], hint: 'Things you draw float up and stay there. Fold a line under her shelf, and one half of it makes the shelf longer.' },
  { base: 'pond-boat', twist: { wire: { x: 0, y: 5, w: 10, h: 9 } }, par: [9, 1], hint: 'Lines can be drawn under water. A deep vee keeps its inside dry, so it floats up to meet her.' },
  { base: 'spill', twist: { ink: 'bouncy', mirror: true }, par: [8, 1], hint: 'Drop a long line into the basket, leaning on its rim, so that it pulls the basket over that way.' },
  { base: 'pin-hang', twist: { dots: true, mirror: true }, par: [6, 1], hint: 'A dot right on the corn will do. Pin it there before you let go.' },
];

const PREFIX = 'daily:';
export const isDaily = (levelId: string) => levelId.startsWith(PREFIX);

const indexOf = (day: number) => ((day % ROWS.length) + ROWS.length) % ROWS.length;
/** The puzzle for a day. After the last row it starts again from the first. */
export const rowOf = (day: number): DailyRow => ROWS[indexOf(day)];
export const dailyLevel = (day: number): LevelDef => levelOf(indexOf(day));

/** The level that a row describes. Its id says which row that is, for its solution. */
export function levelOf(index: number): LevelDef {
  const { base, twist, par, hint } = ROWS[index];
  const level = twisted(LEVELS.find((l) => l.id === base)!, twist);
  return { ...level, id: `${PREFIX}${index + 1}`, hint: hint ?? level.hint, intro: noteOf(twist), par: { time: par[0], shapes: par[1] } };
}
