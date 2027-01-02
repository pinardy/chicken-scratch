# Development

React 19 + TypeScript + Vite, installable as a PWA, playable offline. Physics by
[planck](https://github.com/piqnt/planck.js) (a Box2D port).

The bird, palette and typeface follow [pinardy/exploding-chickens](https://github.com/pinardy/exploding-chickens).

## Commands and deployment

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # replays a scripted solution for every level
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ locally
```

`dist/` is plain static files with relative paths (`base: './'`), so it can sit behind any path
prefix on nginx, an OpenShift route, or an IIS virtual directory. Nothing is fetched from a CDN at
runtime: the font, the physics engine and the icons are all in the bundle, and the service worker
precaches the lot on first load. Installing as an app needs HTTPS (or `localhost`).

### GitHub Pages

`.github/workflows/deploy.yml` tests and builds every pull request, and publishes `main` to GitHub
Pages on each push. The tests are dealt out to four machines (`npm test -- --shard=1/4` and so on).
One-time setup: in the repository's **Settings > Pages**, set **Source** to **GitHub Actions**.

## Game rules

- **Draw anywhere that is empty.** A line cannot start inside an object or pass through one; it
  stops at the obstacle. Areas behind chicken wire are out of bounds for drawing.
- **Nothing moves until your first shape lands.** The clock starts at the same moment.
- **Ink is weight.** Lines have a fixed thickness, so a longer line (or a dense scribble) is heavier.
- **A tap makes a dot.**
- **Stars:** one for solving, one for finishing inside the time target, one for staying at or under
  the shape target.
- **Sections:** the classic levels are grouped into Easy, Medium, Hard and Expert tiers, followed by one
  chapter per mechanic: Special inks, Farm hazards, Pins, Ink limit, Ink choice, Eggs, The pond, Rope, Magnets,
  Gates, Crates, Burrows, Honey ink, Conveyor belts, Windmills, Fire, Little followers, Eraser, Slingshot, Scissors, Mud and snow, House on wheels, Four seasons, Contraptions, Lifts, On the moon, Vanishing ink,
  Mirror, Fireworks, Breakables, Goat and crow, High water, Stamps, Circuits, Thunderstorm, Upside down, Mushrooms, One way only, Hatching, Bees, Mole and pig, Tilt, Vines, Gears, Elastic ink, Geysers, Popcorn, Sheepdog, Bells, Scales, Sunbeams, Tractor, Hush, Bubbles, Paint, Dominoes, Cannon, Little planets, Zip line, Hot air, Whirlwind, Grain, Glider ink, Keys and cages, Day and night, Jelly, Sleepwalking, Echo ink, Knife, Whistle, Bellows, Fog, Ink drops, Where to start, Hop, Swap, Frost, Scarecrow, Magnet ink, Growing ink, Pens, Triplets, Rival rooster, Parachute, Portals, Clay, Motor ink, Rewind, Gust, Levers, Double, Yoked hens, Talents. Harvest festival, County fair and Barnyard mix them, and At night puts out the lights. The last level of a chapter is a boss. Every section is open from the start; inside one, solving a level opens the next two, so one unsolved level can always be skipped.
- **Undo** takes back the last shape, pin or Let go, as often as wanted, also after a loss but not after a win.
- **Stars unlock the hen collection.** Breeds and hats open at set star totals and are worn everywhere.
- Keyboard: `Space` let go (pin levels), `U` or `Ctrl`/`Cmd`+`Z` undo, `R` restart, `H` hint, `1`-`9`, `0`, `-`, `=` and the key left of `1` pick an ink (where there is a choice), `P` and `Shift`+`P` the next and the last pen, `←` and `→` tip the board (on tilt levels, for as long as they are held), `E` eraser, `K` knife, `W` whistle, `J` hop, `V` swap, `C` frost, `X` scarecrow, `B` rewind, `G` gust, `D` double and `L` lever (`Shift`+`L` for the next one), where there is one, `G` back to the last flag (on tall boards), `F` fast-forward (hold or tap),
  `[` and `]` previous and next level, `Esc` back to levels, `Enter` next level after a win.
- The browser or Android back button returns from a level to the level list.
- Sound effects are synthesised (no audio files). Music, sound effects, vibration and less movement each have a switch
  in the settings, behind the gear. The game waits while they are open.
- Background music is synthesised too. It starts with the first tap, click or key press
  (browsers block it before that) and pauses while the page is hidden.

### Bonus challenges

Every built-in level has one extra challenge, such as "Use nothing but dots." It is kept back until the level has
been solved, but meeting it earns the level's feather in any winning attempt, the first included.

- The challenges are in `src/game/bonuses.ts`, one line per level id. The kinds are the `Bonus` type in
  `types.ts`, and `BonusTracker` in `src/game/bonus.ts` judges them.
- A pin counts as used even if it is taken out again. Dots count as straight. A circle is a closed, roundish loop.
- Each has a script in `tests/bonusSolutions.ts`. The tests check that it wins, that the ordinary solution doesn't
  meet the challenge, and that nudging it does no harm. A challenge should ask for another idea or real finesse.
- Player-made levels have none.

### Special inks

A level with an `ink` gives every shape drawn in it that ink. The numbers live in `src/game/inks.ts`.

- **Bouncy** springs moving things off it. It lands softly itself, so it stays where it was drawn.
- **Ice** has almost no friction.
- **Balloon** floats up, and more ink lifts more. About 2.7 m of line balances one hen. A balloon that
  leaves the top of the board is switched off; it still counts as a shape used.

### Ink choice

A level with `inks` lets the player pick an ink before each shape; the first in the list is picked to begin
with. Each shape keeps the ink it was drawn with. `InkPicker.tsx` holds the buttons, and `inkPots.ts` lays them out: side by side while every pot
fits at 44 px, in two rows beside the board, and as a strip that scrolls sideways under it. The picked ink is always brought into view.

### Ink limit

A level with `inkLimit` has that many metres of line for the whole attempt, shared by every shape and every
ink (`src/game/inkPot.ts`). A line costs the length of the finished, smoothed shape, a dot about 0.33 m, and
only undo gives anything back. When the pot runs dry the line stops there. `InkGauge.tsx` shows what is left.

### Farm hazards

These are ordinary pieces with an extra field. The simulation is in `src/game/yard.ts`.

- **Fan:** a fixed box with `wind: { reach, push }`. It blows out of its local +x face, so turn it with
  `angle`. Solid things block the wind and shelter what is behind them; drawn shapes are pushed too.
  `push` is the acceleration a hen feels near the fan, in m/s²: gravity is 10, so an updraft needs more.
- **Trampoline:** a fixed box with `spring`, the height in metres of the first bounce. The height is the
  same whatever lands and however fast; repeat bounces fade. Only the top is springy.
- **Fox:** `shape: { kind: 'fox', w }`. Touching a hen or chick ends the attempt, with no `lose` rule needed.
  Give him `fixed: true` to stand still or `patrol: { to, speed }` to pace. He turns back at movable things
  in his way but walks through fixed pieces, so keep his path clear of those. He is 0.66 `w` tall, so
  `y = 0.33 * w` puts his feet on the floor.

### Pins

A level with `pins` holds the board still until the player presses **Let go** (or `Space`).

- Tapping on or near a drawn shape puts a pin through it; tapping the pin takes it out again. Taps snap to
  the ink, and reach further for fingers than for a mouse.
- One pin makes a pivot. Two pins in one shape hold it fast.
- After letting go, players can still draw, pin and unpin.
- The tap and reach distances are constants at the top of `useDrawingInput.ts`.

### Eggs

Any moving piece with `fragile` breaks at a knock harder than that many m/s, which ends the attempt with no
`lose` rule needed. The cracks and the spill are painted as an egg's, so pair it with `skin: 'egg'`. The
rules are at the top of `src/game/eggs.ts`; in short:

- A drop of `h` metres onto something hard is a knock of `sqrt(20 h)`. The chapter uses `fragile: 5`, a drop of
  1.25 m, everywhere. Before anything moves, a dashed egg shows how far each one can fall.
- Slopes, light things and things that give way knock less. Bouncy ink and trampolines halve it.
- Weight and water don't hurt, and knocks don't add up.

### The pond

`water` is a list of rectangles whose top edge is the surface. The simulation is in `src/game/pond.ts`.

- Things float as if they were solid out to their outline, while weight still comes from ink. So hollow
  shapes and boats float, and bare lines, dots and dense scribbles sink. Ice always floats.
- Boats and baskets keep their inside dry. Hens and chicks sink, slowly.
- Wind pushes floating things along, and lines can be drawn through water.

### Undo

`Attempt` in `src/game/undo.ts` is the `Game` that a level is played with. It notes every input and the physics
step it came at. To undo, a second attempt plays them all again from the start and stops just short of the last
one, which works because the engine always does the same thing with the same inputs. `Rewinder` plays ahead in
spare moments, so that the next undos are ready when they are asked for.

- If the board was moving at that point, it is held still until the next shape (or Let go).
- **Two rules keep it working.** All the state of an attempt lives in its `Game`, and never comes from the clock
  or `Math.random`. And any new kind of player input has to be noted and repeated in `Attempt`.

### Hints

They show where to draw without being on the board: a `Mark` (`src/game/marks.ts`) is painted, never simulated.

- The level's `hint` comes first, then the outline of a known solution, one shape at a time
  (`src/game/hints.ts`). The solutions are in `src/game/solutions/`, a chunk that is fetched when a hint is first
  opened. The tests play the same ones, so an outline is always one that works. Player-made levels have words only.
- One guide shows at a time: the hint, else the level's own `guide`.
- Hints cost no stars or feathers.

### Fast-forward and replay

- **Fast-forward** (`src/game/speed.ts`) runs more of the same physics steps per frame, so an attempt turns out the same
  at any speed, and time is counted in the game's own seconds. A slow phone speeds up less.
- **Replay:** `Playback` (`src/game/playback.ts`) is an `Attempt` that plays the inputs of the won one by itself. It takes
  the place of that attempt as an undo does, ignores the player, and counts for nothing. Use `ownAttempt(game)`
  for the attempt that the player made.

### Winning

- `src/game/cheer.ts` decides how big the celebration is: a burst for a level's first three stars or a better
  three-star run, a puff for smaller progress, and nothing for a repeat. It belongs to the won attempt, so it doesn't
  come back after a replay.
- **Sharing:** `src/share/picture.ts` paints a 1080 x 1920 PNG with the game's own painters. It is made on the device and
  nothing is uploaded. It has to be ready before the tap, as iOS only allows sharing right inside one.

### Finding a level

`src/game/whatsLeft.ts` picks the level for the Continue sign, going on from the last one played: unsolved levels first,
then missing stars, then missing feathers. It also has the rules for the barn's filter.

### Settings and dialogs

- **Less movement:** anything that moves only for show asks `lessMotion()` in `src/game/motion.ts`, or goes by
  `html[data-motion='less']` in CSS. Don't use the `prefers-reduced-motion` query: the player can overrule the device.
- **Dialogs** over the game use `PaperDialog.tsx`, which also keeps the game's keys off while it is open. Anything else that
  covers the game should call `useModal()`.

### Rope

Rope is the fifth ink (`src/game/rope.ts`). A line becomes a chain of short links that hangs, swings and tows.

- An end drawn within 0.35 m of something ties on there: fixed or moving pieces, the floor, walls and drawn
  shapes, but not the fox or anything behind chicken wire. A rope can be started right on top of a piece.
- It weighs what plain ink does, sinks, passes through other rope, and is at most 12 m long.
- Levels that offer rope make each physics step in three rounds. Contact listeners fire in every round, and an
  impulse read off a contact is that of one round only.
- A drawn rope has many bodies. Use `bodiesOf(shape)`, not `shape.body`, for anything about a whole shape.

### Magnets

A fixed box with `magnet: { reach, pull }` pulls every piece with `metal: true`: buckets (cups), weights (boxes)
and cannonballs (balls). A negative `pull` pushes; 40
either way is as strong as the link format allows. The rules are at the top of `src/game/magnets.ts`; in short:

- The pull is `pull` m/s² at the magnet, half that halfway out, and nothing at `reach`. Gravity is 10.
- Nothing shields it. It works on metal only, so what is in a bucket is dead weight.

### Buttons and gates

- **Button:** a fixed box with `button: { opens, load, stays }`. It goes down once things weighing `load` metres
  of plain line rest on it (1 if left out). With `stays` it never comes up again; it has a padlock.
- **Gate:** a fixed box with `gate: { to }`, the place it slides to while any of its buttons is down. It carries
  what stands on it or is tied to it, and waits for anything else in its way.
- A button feels the average of the last 0.4 s, so knocks don't count. A hen weighs about 4 m.
- What starts out with enough weight on it starts pressed. The code is in `src/game/gates.ts`.

### Crates

A piece with `breaks` is smashed by a knock harder than that. The rules are at the top of `src/game/crates.ts`; in
short:

- What counts is weight times drop. `breaks: v` just gives way under a hen falling `v * v / 20` metres, or when
  metres of line times metres of drop reach `v * v / 5`.
- Weight alone does nothing, knocks don't add up, and springy things hit half as hard.
- Whatever smashes a crate goes on through it, slower. A crate that falls hits as hard as it is hit.

### Burrows

A fixed box with `burrow: { to }` is a hole that leads to the burrow with that id. What goes in comes out there. One
without `to` is only a way out. The code is in `src/game/burrows.ts`; in short:

- Anything goes in that fits through the mouth whichever way round it is, unless it is pinned, pivoted or tied.
- It comes out as fast as it went in, within 45 degrees of straight out. If the far end is blocked it waits.
- Falling back into the hole it came out of costs a third of its speed, and nothing goes down one hole more than ten
  times, so every attempt comes to an end.
- The sign on a burrow (a carrot, a mushroom and so on) is that of the end it leads to.

### Honey ink

Honey is the sixth ink (`src/game/honey.ts`). It is as stiff as plain ink, and whatever it touches is stuck to it at once
and for good, except ice, corn and the fox. While a line is being drawn, yellow rings show what it will stick to.

- What is stuck together moves as one, and not at all if any of it is stuck to something fixed. Two things that nothing
  can stop tear it.
- It is soft: it never breaks an egg.
- Other parts of the game ask `clump(body)` what is stuck to what.

### Conveyor belts

A fixed box with `belt`, its speed in m/s along its top (`src/game/belts.ts`). A minus sign turns it round, and so does a button
whose `opens` is its id. The underside goes the other way.

- It carries things along until they are as fast as it is, uphill too, up to about 30 degrees. On ice things slip.
- Hens ride sitting down, instead of spinning on the spot. Following chicks use their own feet.

### Windmills

`shape: { kind: 'mill', r, sails }` with `turn`, its speed in degrees a second (`src/game/mills.ts`).

- A mill is a motor with limited strength: at its tip a sail lifts as much as 16 m of line weigh. Anything heavier, or
  wedged tight, holds it up until it is out of the way.
- It starts with the attempt and never comes to rest, so nothing may wait for it to. `Game.restless` says that something
  keeps moving, and `isMoving()` leaves the mills out.

### Fire

A piece with `fire` is alight from the start: a campfire, or a glowing coal if it is a ball. One with `burns` can catch fire,
and is gone that many seconds later. The code is in `src/game/fire.ts`.

- Fire spreads to what it touches, and to what is just above it.
- A drawn line is a fuse: fire runs along it at a metre a second, both ways, and leaves nothing. Burnt through in the
  middle, it falls in two, so a burnt line can have more than one body. Use `bodiesOf(shape)`.
- Ice doesn't burn, balloons pop, and water puts anything out. A bird that touches fire ends the attempt.
- The conditions `burning` and `burnt` go with it.

### Chicks that follow

A chick with `follows`, its speed in m/s, walks to the nearest hen (`src/game/followers.ts`).

- It only knows left and right. It walks off edges and into the fox, climbs a bit less than 60 degrees, and is stopped by
  anything taller.
- It needs grip: on ice, in the air and in the water it goes nowhere.

### Eraser

A level with `erasers` lets the player rub out that many of the drawn shapes, one at a time (`src/game/eraser.ts`): by tapping
one once things move, or with the Eraser button. It still counts as a shape, and its ink doesn't come back. It can't be
combined with pins, as both work by tapping a shape.

### Slingshot

A fixed box with `sling`, its top speed in m/s (`src/game/sling.ts`). Press the pouch, pull back and let go, and whatever lies in
it flies off the other way. How heavy it is doesn't matter.

- Two metres of pull is full power, and less than 0.3 m does nothing. Leave room for that on the side it is pulled to.
- It works again whenever there is something in the pouch. Things stuck on with honey go along, pinned things don't.
- A shot sets the board going, as a first shape does, and is an input of its own. A level can be won without drawing anything.
- The sails of a windmill go behind a slingshot instead of bumping into it.

### Scissors

A fixed box with `snips: { every, first }`. They snap shut on that beat and cut any line, rope or string of honey that is on the
dashed line between the blades (`src/game/snips.ts`). Birds and pieces are safe.

- Both halves go on just as they were, with their pins, knots and honey. Dots and lines shorter than 0.6 m slip out.
- **`game.shapes` or `game.drawn`:** a shape cut in two is two entries in `drawn` and one in `shapes`. Anything that counts or
  numbers the player's shapes has to use `shapes`.

### Mud and snow

- **Mud:** `mud` is a list of rectangles, like `water` (`src/game/mud.ts`). It only holds on, by so much per metre of width: a hen sinks slowly
  and stays down until something moves her, and a line that lies flat stays up. It is soft enough for eggs.
- **Mud is a joint.** Code that asks whether a body is tied to something has to leave out `isMudGrip(joint)`.
  `Grip` in the same file works around a bug in planck 1.4.2, and has to go once planck fixes it.
- **Snowball:** a ball with `skin: 'snow'` (`src/game/snow.ts`). It gets 20 cm wider for every metre it goes along a piece with
  `coat: 'snow'`, up to 1.8 m. Fire melts it.
- **Coats:** `coat` is for fixed boxes and polygons. `ice` is as slippery as ice ink. `snow` is no more slippery than what is under it.

### House on wheels

`shape: { kind: 'cart', w, h }` is a hen house that rolls (`src/game/carts.ts`). It stands still on level ground and sets off on slopes
over 3 degrees. Whoever is inside goes along, and stays dry on the pond. Its inside is the zone `<id>.inside`.

### Four seasons

`season` changes the scenery and adds weather. It is only for show; what is icy or snowy says so with `coat`.

### Contraptions

`tall` is the height of the board in metres, if it is more than fits on the screen. The view (`src/game/camera.ts`) follows the hen, holds
still while a line is drawn, and lets the player look around with two fingers, the wheel, the arrow and page keys or the buttons.

- **Flags:** `checkpoints` is a list of rectangles. When the hen gets to one its flag goes up, and the player can go back to that point
  as often as they like. Time and shapes until then still count. Put them where she comes to rest.
- **Solutions:** `flag: n` makes a shape wait for flag number `n`, and `at` then counts from there.
- `npx tsx scripts/stages.ts <level> [tries] [stage]` tries the puzzles of a level one by one.
- Tall levels can't be shared as a link, so the editor doesn't offer them.

### Lifts

A moving box with `lift: { top, to }` hangs level from a wheel at height `top` (`src/game/lifts.ts`). `to` names the lift at the other end of
its rope, which has to name it back. As one goes down the other goes up by as much, and the heavier side sinks.

- The wheels are a little stiff: less than 0.2 m of line makes no difference, and a dot is enough to tip the balance.
- One stops at the floor, at its wheel or at anything solid, and then so does the other. Without `to` a lift stays where it is.
- Rope and wheels are scenery. Only scissors and fire can part the rope, and then both platforms are loose boards.
- In the editor, `src/editor/liftLinks.ts` keeps the pairs right when a lift is added, copied or taken away.

### On the moon

`moon: true` makes gravity a quarter of what it is on the farm (`src/game/moon.ts`), so a fall takes twice as long and ends half as fast.

- What is measured in m/s goes four times as far: shots, burrows, the end of a belt. Eggs and crates take four times the drop.
- Wind, magnets and rockets push as hard as ever, so they are four times as strong against weight.
- A trampoline's height, a fox's hops, a button's load and what water and mud bear stay the same.
- **Never write 10 for gravity.** Ask the world, or use `weightIn(world)` and `paceIn(world)`, which are exactly 1 on the farm.

### Vanishing ink

The ink `vanish` is plain ink that is gone four seconds after it was drawn, or after Let go (`src/game/vanish.ts`). The clock stands still
while the board waits. Whatever lay on it falls, its pins come out and its knots come loose. It still counts as a shape, and gives no ink back.
Pieces of a line that was cut or burnt all go at the time the whole line would have.

The board doesn't count as settled while a line has time left, and the hints wait before every shape of such a solution.

### Mirror

`mirror: true` puts a mirror down the middle that copies the pen (`src/game/mirror.ts`). A shape and its reflection land together, count as one
and cost ink once. From then on each goes its own way, so a pin or the eraser only gets the one it is used on.

- The pen can't pass the mirror. Something solid in the way on either side stops both lines, but chicken wire only stops the pen.
- **The reflection is the last entry of `game.drawn`**, with `twin` set. For what was drawn last, use `game.shapes.at(-1)`.

### Goat and crow

Two fixed pieces with shapes of their own (`src/game/goat.ts` and `crow.ts`, painted in `render/animals.ts`).

**The goat** (`butts` in m/s, `faces`; right is the default, so leave it out)

- He minds what comes close in front of him, from his feet to the top of his head. His back is a safe step.
- He lowers his horns for 0.4 s, butts, and rests for 1 s. Things leave at 45°: a hen and anything lighter at `butts`, heavier things slower.
- He ignores rope, whatever is pinned or stuck to the board, more than 5 hens in weight, and what is behind something solid.
- He butts a thing once each time it comes up to him, and at most 8 times in an attempt, so that every attempt ends.
- To an egg it is a knock like any other. He harms nobody else.

**The crow** (`drops: [x, y]`)

- He takes what lies still, is no longer than he is and lighter than a hen: chicks, eggs, small drawings, half a thin plank. Never a hen, nor what is held, on fire or in the water.
- He has to see it from his perch. Solid things hide it, chicken wire doesn't. At night he sees only what is lit.
- Metal comes first, then whatever is nearest. He takes each thing once.
- He and his load pass through everything. He lets go at the ring, or just above if there is something in the way.
- In a flood he flies off for good once the water is up to his perch. A goat up to his belly stays put, but butts nothing.

### Fireworks

A moving box with `rocket: { push, lasts }` (`src/game/rockets.ts`). Any fire that touches it lights its fuse, and 0.7 s later it flies the way
its cap points, for `lasts` seconds. `push` is m/s² for its own weight, so whatever it carries, pushes or tows slows it down. With no more push
than gravity it stays on the ground.

- Only the flame at its tail is hot, and only while it burns. It lights hay, ink and other rockets, melts ice, and is the end of a bird.
- Water at its tail puts out the fuse, which can be lit again, or the flame, which can't. Once spent it is a light, empty tube.
- Nothing lights a rocket on a level without a fire.

### Breakables

- **Glass:** a box with `breaks` and `skin: 'glass'`. Unlike a crate it goes by speed alone, so a dot at speed breaks it.
- **Thin planks:** `snaps` is how hard a knock they take, measured as for crates. They break where they were hit (`src/game/snaps.ts`).
  A fixed one hangs in two from its ends, a loose one becomes two boards. The halves are new pieces, `<id>~1` and `<id>~2`, which no condition
  can name. The plank itself is `broken`.
- **Ice:** a slippery block with `melts`, the seconds it lasts within half a metre of something burning (`src/game/melt.ts`). It really gets
  smaller, and then it is `melted`. A lamp gives no warmth.

### High water

`flood: { to, speed, after }` lets water rise over the whole width, `after` seconds from the first shape, until it is `to` metres deep
(`src/game/flood.ts`). It is the pond's own water with a surface that moves, and it swallows the ponds.

- A hen, chick or egg that is all the way under for two seconds is lost, without the level having to say so. In a boat they stay dry as long as
  part of it is above the water.
- Fires and lamps go out for good, foxes run off, and buttons don't feel it.
- The board isn't settled until the water has stopped.

### Stamps

On a level with `stamps`, a list of up to eight ready-made shapes, nothing can be drawn. Each can be put on the board once
(`src/game/stamps.ts`, `useStamps.ts` and `StampTray.tsx`). In a solution, `stamp('hook', x, y, turn)` from `src/game/solutions/shapes.ts` makes
the line. From then on it is a drawn shape in the level's ink.

`drawShape` takes any line that is one of the stamps left, to within 6 cm, and turns down everything else. `inkLimit` means nothing here.

### Circuits

Copper ink (`ink: 'copper'`) and anything metal carry power from a `battery` to whatever they touch, or nearly touch: gaps of up to 15 cm count
(`src/game/circuits.ts`). There is no way back to the battery to worry about.

- A `bulb` lights up, and shines as far as it says, like a lamp. A fan, magnet, mill or belt with `wired: true` only works with power, and a gate
  with it opens either by that or by its button. None of them pass the power on.
- One bit of copper, metal, bulb or battery under water, and everything joined to it is dead. The spot is marked. Mud does no harm.
- Power that comes and goes for less than a quarter of a second counts as being there. The condition is `powered`.

### Thunderstorm

`storm: { every, first }` has lightning strike whatever is highest, `first` seconds (or `every`) from the first shape, and every so many seconds
after that (`src/game/storm.ts`). A spark shows all the time what that is, with a red mark if it is a bird.

- Only solid things count: pieces and drawn shapes, fixed or loose. Not corn, zones, water or mud. Of two that are as high, it is the left one.
- Hay and ink catch fire, rockets take off, balloons pop, and crates, glass, thin planks, ice blocks and snowballs are gone. Foxes and crows leave for good, bees
  come out, and a hen, chick or egg is lost. Everything else shrugs it off, a `rod` above all.
- The condition is `struck`, for pieces. The flash is faint, and left out where the player wants less movement.

### Upside down

In the rectangles of `upside` everything falls upwards (`src/game/upside.ts`), each part of a thing for itself: what is halfway in is held up by one half.
So the top edge is like the surface of a pond, where things come to float.

- Foxes, goats, crows, the mole and what is nailed down don't care. Chicks walk along ceilings, and eggs crack on them.
- What a body weighs is set anew at every step. Whoever makes a body from another one uses `ownScale` (`turns.ts`) and not its
  gravity scale, and whoever needs to know which way it falls asks `turnOf` or `scaleAt`.

### Mushrooms

A box with `mushroom` is a patch that makes whatever is loose half as big (`shrink`) or twice as big (`grow`) as soon as it touches it
(`src/game/mushrooms.ts`). Nothing gets smaller than half its size, bigger than double, or longer than 14 m.

- It works once, and again when the thing has been away from the patch.
- Pieces weigh a quarter or four times as much. Lines keep their thickness, so they weigh half or double.
- Not what is tied, pinned, pivoted, honeyed or on a lift, nor rope, foxes and other animals that walk. Where there is no room, it grows as far as it can and
  waits.
- The body stays and only gets new shapes. A mechanic that keeps the size of something for itself has to hear of it in `Mushrooms.resize`.

### One way only

- **Platforms:** a fixed box with `oneway` is solid on top and at its ends, and lets through what comes up against its underside
  (`src/game/oneway.ts`). That is settled when the two first touch, and holds until they part, so what only gets halfway falls back. Turned by 90 it is a door to
  the left, by -90 to the right, and by 180 a trapdoor. Lines can't be drawn across it, and going through is no `touch`.
- **Turnstiles:** a `mill` with `ratchet` (`src/game/turnstile.ts`). Nothing drives it. It can be pushed round the way of its arrows, by about half a metre of line at the
  tip of an arm, and is as solid as a shelf the other way.
- `Oneways` has to listen to contacts before anybody else does. A new listener should skip contacts that are switched off, or ask
  `game.oneways?.isPassing(a, b)`. `isMill` leaves out turnstiles.

### Hatching

An egg with `hatches` comes out as a chick after so many seconds of warmth: within a metre of anything alight, or right up against a hen
(`src/game/hatching.ts`). The seconds add up and are never lost. Two fires are no quicker than one, and touching the flames loses the egg.

The chick has the egg's id, and walks to the hen as in Little followers. The condition is `hatched`. A mechanic that keeps a list of eggs or birds has to
hear of it in `Hatching.hatch`.

### Bees

A box with `bees` is a hive, whose swarm is out for that many seconds once something has knocked on it, harder than 1.2 m/s (`src/game/bees.ts`).

- They go for the nearest hen, chick or fox and push it along, away from the side they came from. A fox leaves for good. They end no attempt.
- Honey ink anywhere on the board is more to their taste. A bird under water is safe, and a hive in smoke or under water stays shut.

### Mole and pig

- **Mole:** a box with `mole: { every, first, kick }` is his hill. Whenever it is time he throws whatever lies on it, with all that is piled on top, at `kick` metres a
  second, whatever it weighs (`src/game/mole.ts`). More than 10 m of line on his hole keeps him in. The dots show how far a hen would fly.
- **Pig:** the shape `pig` trots to the nearest corn that he can walk to and eats it, which is the condition `eaten` (`src/game/pig.ts`). If that was the corn of the goal, the
  attempt is over. He stops for anything that weighs as much as 1.5 m of line, and carries whoever sits on his back.
- Both give up after a dozen goes that came to nothing, so that a board can come to rest.

### Tilt

With `tilt`, the most degrees it can be, the player tips the board for as long as a button or an arrow key is held, or with the phone itself where it has a sensor
(`src/game/tilt.ts`, `TiltControls.tsx`, `useDeviceTilt.ts`). Really it is gravity that turns, by a degree a step, and nothing moves before the first shape.

- Tipping is one of the inputs that undo and replays go by. In a solution it is `tip(at, degrees)`.
- Water and mud stay level with the board. Foxes, goats, crows, gates and lifts don't mind.
- The picture of the board leans over a little, so whoever turns a pointer into a spot on the board uses `pointOn` from `render/tilt.ts`.

### Growing vines

A fixed box with `vine`, how many metres it gets long, is a pot with a seed (`src/game/vines.ts`). A box with `pours` is a watering can with so many seconds of water in it, which
runs out while it is tipped towards its spout (`cans.ts`). The condition is `grown`.

- Water from a can, a geyser, a pond or a flood wakes the seed. The vine then grows a metre a second, up along whatever keeps still, and by itself no more than a metre high.
  `climb.ts` works out the way, which dots show beforehand.
- It holds on to neither ice, dots, animals nor anything that moves. What has grown stays, is as solid as a shelf, and is part of the pot.
- It burns like a line, and scissors cut it. Then it grows no more.

### Elastic ink

The ninth ink, and a kind of rope (`src/game/elastic.ts`, on top of `rope.ts`). Ask `isRope(ink)` where both are meant.

- A line wants to be half as long as it was drawn. It pulls in step with how far it is stretched, whatever its length, and hardly gives beyond twice
  the drawn length. Whatever its ends hold is pulled together.
- With both ends loose and close to each other, it is a rubber band.
- Cut, burnt or rubbed out it lets go and snaps back. It weighs half of what other ink does.
- Tied to it, nothing fits down a burrow.

### Glider ink

The tenth ink, on key `0` (`src/game/glider.ts`). A line sails the way it was drawn, 2 m across for every 1 m down, sinking at 1.25 m/s whatever its length.

- A load shares in that: the way across is 2 / (1 + load / own weight), and with more than twice its own weight on board it drops. Hens and balls sit still on it.
- Bumping its nose into something fixed turns it round. Loose things it pushes.
- Lying on something it is plain ink. It flies again when that is gone.
- Dots, lines steeper than 60 degrees, lines whose ends are close together and whatever is wet, burnt or pinned don't fly. Wind lifts it for 8 s at most, so every flight ends.
- The dots show the way of the empty line, as far as that can be known.

### Gears

A box with `hub: { turn, opens }` is a hub (`src/game/gears.ts`). `turn` is how fast a motor turns it, in degrees a second, and 0 is a hub that turns freely.

- A loop that goes most of the way round a hub becomes a truly round wheel, and wheels that nearly touch are made to mesh. Any other line across the middle of a
  hub goes on as it is. There is one shape to a hub.
- `opens` is a gate that the hub winds up as it turns, either way round, and that sinks again when it turns back or stops. The condition is `spinning`.
- A motor can be `wired`, and a copper wheel passes on power. The board counts as settled when only motors still turn, and `Mills` keeps an eye on that,
  so there can be a `Mills` without a single mill.

### Geysers

A box with `geyser: { every, first, lasts, high }` shoots up hot water so many seconds from start to start (`src/game/geyser.ts`). It carries what is in the way until that is
`high` metres up, and holds it there. A dashed column shows how far it gets, and a tag when.

- The first thing in the way keeps dry whatever is behind it. More than about 20 m of line is too heavy for one of the usual width.
- It puts out fires, melts ice and snowballs, warms hatching eggs and sees off any fox. It harms no bird and no egg, and pops no corn.
- Ask `geysers.wets(body)` or `geysers.reaches(spot)` during a step for whether something is in a jet.

### Popcorn

A ball with the skin `kernel` and `pops`, how many seconds of heat it takes (`src/game/popcorn.ts`). Without `pops` it has popped already. The condition is `popped`.

- It gets hot where a hatching egg gets warm, and the seconds add up. Lightning pops it at once.
- It swells to twice its width, jumps, and gives what it touches a push. In a full room the weakest crate, pane or plank gives way.
- Popcorn is soft enough for an egg to land on. It floats and burns, and the pig eats it.

### Sheepdog and sheep

The shapes `dog` (with `herds`, his speed) and `sheep` (with `shies`, hers) are in `src/game/herd.ts`. How they walk is in `legs.ts`, which they share with the pig.

- Every shape is an order: all dogs run to right below where the pen came up. A wall, a wide gap or a sheep in the way stops them.
- Sheep run from any dog or fox within 1.2 m on their level, and those close by go along. At an edge they wait, then step off.
- As the end of a line matters, hints show a flag there (`Mark.ends`), and the order of the shapes counts.
- In a level each of them sets off no more than 25 times an order, so that a board can come to rest.

### Bells

A box with `bell`, its note from 1 to 8, rings when something knocks on it harder than 1.2 m/s, or when lightning strikes it (`src/game/bells.ts`). The condition is `rung`.

- `tune` on a level is the ids of the bells to ring, in order. A wrong one starts it over. Every note has a sign, so that nobody needs to hear it.

### Scales

A fixed box with `scale` is the post of a pair of scales (`src/game/scales.ts`): a beam `arm` metres to either side, and a pan `drop` metres below each end. The
condition is `balanced`.

- A metre of plain line is the unit of weight. A hen weighs about 4 of them, a dot a third of one, and balloon ink takes 1.5 off for each metre.
- Balanced means within 2.5 degrees of level for half a second, something in both pans, and hanging free: nothing on them may touch the ground or be pinned or
  tied to anything. That is about a quarter of a metre of line to either side.
- What each pan holds is read from its hinge, so wind, water and balloons count without a special case. Beam and pans are bodies of their own, not pieces, and
  are put to sleep once they hang still.
- The tag under a pan says what it holds, and while drawing, one by the dial says what the line in hand will weigh.

### Sunbeams

A fixed box with `beam` is a spotlight: its light leaves the top face and travels that many metres in all, with 16 bounces at most (`src/game/beams.ts`). A box
with `bud` opens after so many seconds of light, added up. The condition is `bloomed`.

- Drawn lines and metal reflect it, on both sides. Ice ink, glass, ice blocks and water let it through. Everything else stops it. It melts ice and snow, and
  sets nothing on fire.
- Light treats a curve as smooth and each side of a corner as a mirror of its own. On a board with a spotlight or a bud, a line that is all but straight becomes
  straight when it is let go, because nobody draws to the degree.
- A mirror's angle should come from what it rests on: a shelf, a ramp with a stop, a pin, a lift or a belt.
- The beam is there before the first shape, and a dashed one shows where the line in hand would send it.
- At night the spot where a beam lands is a light of 1.2 m (`lit`, foxes, crows).

### Tractor

The shape `tractor` has an axle at each end. A loop drawn round one becomes its wheel, as on a hub (`gears.ts`, with what is the tractor's own in `tractor.ts`).
`drives` is how fast the engine turns them; without it the axles turn freely, and it is a trailer.

- A tractor lies on its belly, so an arch from the ground over the axle counts as a loop too. A loop round both axles is no wheel.
- Big wheels are fast and climb steps, small ones are slow and strong. On the farm it gets up slopes of 28 degrees, and up a step of half a wheel's radius.
- The engine starts when both axles have something, or 3 seconds after the first. It leans on what it can't push, with its wheels still, and cuts out when they
  have slipped for 4 seconds, so that the board comes to rest.
- Its wheels don't mesh with those on fixed hubs, and they pass in front of birds, eggs and the ropes tied to it.
- On the moon, the engine is as much weaker as everything is lighter.

### Dominoes

A piece with the skin `domino` is an ordinary loose box, looked after by `src/game/dominoes.ts`. The condition is `toppled`, for one tile or, with `ROW`, for all that
stand at the start.

- A tile has fallen once it leans more than 45 degrees either way, and stays fallen. In a close row they come to rest at about 58.
- Tiles of 0.25 by 1.2 m topple one another when they stand 0.5 to 1.3 m apart, middle to middle. Closer than that, they hold each other up.
- A tile that is named in a lose condition has a star and must stay up. It doesn't count for `ROW`.
- `tilted` is still read, but for dominoes the editor makes `toppled`.

### Bubbles

A box with `wand` blows bubbles of `size`, one every so many seconds (`src/game/bubbles.ts`). They leave the way the wand points and then rise at 1.2 m/s, on the farm,
on the moon and in water alike.

- They are circles that the engine moves, not bodies. So they block no line and push nothing, and undo and replay bring them back exactly.
- An empty one takes the first loose piece whose middle it gets, if that fits, weighs no more than one and a half hens and isn't tied to anything. Whoever is
  inside touches nothing and stays dry.
- Whatever is drawn bursts them, but for bouncy ink, along which they glide as they do along shelves and walls. So do animals, blades, sails, fire and
  whatever else is loose. After 15 seconds they burst by themselves.
- A full one bursts at the top of the board, so nobody floats away.
- The wand goes on blowing without keeping the board from settling, once nobody new could get in.

### Hush

A dog with `naps` is asleep (`src/game/hush.ts`), and how deep is a number from 1 to 10. A knock makes a ring, and if that reaches him he wakes up. The condition is `woken`.

- The ring's radius is the root of 2 * (metres of plain line) * (drop - 0.45), so twice as far takes four times the drop. The first 0.45 m of a fall are silent, and
  so are rolling, sliding and leaning. Knocks never add up.
- `naps` 4 is normal. The distance goes with the root of 4 / `naps`.
- Hay, snow, honey, rope, elastic and balloon ink are silent, whichever of the two is made of them.
- **A new thing that is loud by itself** calls `hear` or has a line in `listen`, as thunder, rockets, cannons, crates, glass, bells and popcorn do.
- A real knock on him, being thrown about and water wake him too. A gentle touch doesn't.

### Paint

A fixed box with `dye` is a pot, from which paint falls to the first solid thing (`src/game/paint.ts`). 1 is red, 2 yellow, 3 blue and 4 green. The condition is `dyed`. A nest with
`takes` has a lid that opens for that colour only.

- Everything loose takes the colour whole, and nothing else about it changes. Yellow and blue make green in either order, and otherwise the new colour covers the old.
- Falling through counts, standing in it doesn't: whoever gets into two showers at once has the colour of the later one.
- Water of any kind washes it off, and what is wet or in a bubble takes none.
- **Never by colour alone:** each has a mark of its own, on the pot, in the shower, on whatever is painted and on the lid. Texts name the colour.
- The board repaints while the showers run, as it does for belts.

### Cannon

A fixed box with `cannon` fires whatever gets into its mouth, `fuse` seconds after the first thing went in (`src/game/cannon.ts`).

- `power` is the speed at which next to nothing would leave. With so many metres of plain line in the barrel it is power * 2 / (2 + metres), and a hen counts as 4. All that is in
  there shares the push and leaves by the same way, one after the other.
- What has its middle in the mouth, or up to 0.45 m in front, is drawn in and held. What is longer than half the barrel stays out, and so does whatever is pinned, roped, in a
  bubble or on four legs.
- A flame at the cannon sets it off at once. Under water nothing goes in.
- What falls back in is fired again, five times at most, so that every attempt ends.
- The dots show the way of one metre of line, worked out once from how the board is to begin with.

### Little planets

A fixed ball with `planet` pulls whatever is loose towards its middle, inside a ring of `reach` metres (`src/game/planets.ts`).

- Inside the ring its pull takes the place of gravity, and is as strong at the edge as on the ground. It fades over the outermost 0.2 m. Where rings overlap, the planet whose
  ground is nearer wins. Outside, things fall as they do elsewhere.
- Every bit of a long line is pulled for itself, so it can lie across two worlds.
- Thin air brings down whatever goes round, in two or three rounds, and lets rolling things stop.
- **Whatever asks which way is down** uses `fallAt`, `pullOn` or `upOn`, not the gravity of the world. A chick, a pacing fox, bubbles, paint and dominoes do. Pigs, dogs, sheep
  and lifts take no notice of planets.
- Arrows show the pull: one barb is less than 13, two less than 24, three more than that.

### Zip line

A post with `cable` holds a wire that ends at `to`, and a cup with `hangs` is a gondola that runs on it (`src/game/zip.ts`).

- A joint holds the wheel on its line, so the gondola can be pushed along but not lifted off. It runs on wires and on anything drawn, rope included, and downhill from a degree or
  two on. Drag grows with the square of its speed. Ice has a third of the drag, and honey holds the wheel fast.
- Off a line, it takes hold of any within 0.35 m. At the end of one it goes on to the next within 0.35 m, or falls.
- The gondola and all that is in it pass by the line it is on, the lines that meet that, and all posts and wires. Everything else stops it, even gates.
- Each end of a wire is a hook. A drawn line that passes within 0.25 m stays on it and turns round it, and on two hooks it is as firm as the wire.

### Hot-air balloon

A cup with `soars` hangs under a balloon that rises while it is hot (`src/game/hotair.ts`).

- `lift` is what it carries besides itself, in metres of plain line, with a hen as 4. Hot, it rises at 1 to 2 m/s. With too much on board it stays where it is.
- Any flame under the cloth, from the iron tray above the basket down to 0.8 m below it, heats it, and a second of that is enough. Something solid in between keeps the heat away: ice
  does, a plain line burns.
- It stays hot for `cools` seconds, loses its lift over the last quarter of that, and sinks at less than 2 m/s. Water at the mouth of the cloth cools it at once.
- A fire that has sent it up only holds it in the air afterwards, or it would bob up and down for ever.
- Basket and cloth don't burn, and it always rights itself. Mushrooms, crows and bubble wands leave it alone.

### Whirlwind

A fixed box with `whirl` is a column of wind that goes to and fro between where it starts and `to`, at `speed` (`src/game/whirl.ts`).

- It takes along whatever has its middle in the column and weighs no more than `lifts` metres of plain line. A hen is 4, an egg 2.4, a chick 1.8. What is tied, stuck or hinged
  together weighs in as one, and there is no limit to the whole load.
- It lets go only where it turns, and doesn't take a thing again before that has been out of the column.
- Something loose and too heavy, or anything pinned or tied to something fixed, turns it round at once. Fixed things, gates, foxes and animals it blows past.
- At speed 0 it never lets go.
- After eight loaded trips without a new shape, or three empty ones, it no longer keeps the board from settling.

### Grain

A fixed box with `silo` pours `grains` grains from its lower end, one every `every` seconds (`src/game/grain.ts`). If a button has its name, it pours only while that is down.

- Grains are bodies, but not pieces: they are in `game.silos.grains`, and **whatever goes by contacts** asks `isGrain(body)`. Four weigh as much as a metre of plain line, 16 as much as a hen.
- They run off anything steeper than about 20 degrees and heap up on what is flatter. A gap of 0.4 m jams.
- Grain is soft: it breaks nothing, and the pen, rope and honey take no notice of it.
- The condition `filled` counts the grains that lie in a basket, a cart or a zone.
- There are 120 on a board at most, which keeps a step under 1 ms, or 2 with rope. In free play the oldest go first.

### Keys and cages

A `key` opens every door (`locked`) and cage (`cage`) with its own sign at the first touch, from any side, and isn't used up (`src/game/keys.ts`). An open lock is gone, floor and
all, and ropes tied to it come loose.

- The four signs differ in shape and in colour. Gates have others.
- Nothing can be drawn, tied or stamped inside a cage that is shut. Wind stays out, but a magnet pulls through the bars.
- A long key has a ring with a real hole and a gap, to tie a rope to or to hook. A key is metal: magnets and crows like it, and power goes through it.
- In a bubble or in a crow's claws a key opens nothing.

### Day and night

With `daynight`, day and night take turns from the first shape on (`src/game/daynight.ts`). It takes the place of `dark`.

- A flower (`blooms`) is a shelf while it is open, by day or by night, and air while it is shut. It never pushes: if something is in the way, it waits.
- A `firefly` lights whatever can burn, by night only. Water puts it out for good.
- A fox sleeps by day, and is in the way like a stone. Whoever touches him at nightfall is caught.
- Nothing else goes by the time of day. The sky turns a little before and after, but the change is at one moment, when the dial in the sun or moon has run out.
- On a level without a clock it is always day, or with `dark` always night.

### Jelly

A loose piece with `jelly`, from 1 (firm) to 10 (soft), gives under a load (`src/game/jelly.ts`).

- It is one stiff body whose contacts are springs, and gives by 30% of its shorter side at most. So it squeezes through a gap of 0.6 to 0.8 of its width, and further with a load on top.
- It takes every knock: eggs land on it unharmed, and it breaks nothing. The firmest throws things back.
- It melts within 7 s of a fire, and lets light through.
- **`softContact.ts` uses what planck keeps to itself**, so planck is pinned to one version. After an upgrade, `tests/jelly.test.ts` tells whether that still holds.

### Sleepwalking

A hen with `walks` (m/s, below 0 to the left) walks from the first shape on, and off every edge (`src/game/walkers.ts`).

- She climbs slopes of up to 55° and steps of 0.2 m, and walks over lines that lie flat. Anything steeper turns her round at a touch, without a push, so a line only has to stand up by itself. A straight post more than about 1° off the vertical topples: give it a foot.
- She pushes along what is lighter than 1 m of line, and turns round if she gets nowhere for 0.45 s. Where there is no room to walk she sleeps on her feet until something moves.
- Once she only goes to and fro, the board counts as settled, though she keeps walking.

### Echo ink

The eleventh ink, on key `-` (`src/game/echo.ts`). What is drawn with it comes a second time, 3 s later in the same place, at rest.

- An echo costs no ink, is no shape on the count and has no echo of its own. It is `drawn` in goals.
- It never lands on top of anything. If something is in its place, it waits until all of it fits. Whatever happens to the first line, the echo comes, and it comes whole.
- A pin, honey or a knot holds only the first one.

### Knife

With `knives`, a swipe cuts every drawn line, lift rope and vine it crosses (`src/game/knife.ts`), by the rules of the scissors: both use `Snips`.

- One swipe costs one cut, however much it goes through. A swipe through nothing is free, and chicken wire keeps what is behind it safe.
- Dots, and lines shorter than 0.6 m, can't be cut. The halves still count as one shape.
- One tool is in hand at a time: knife, eraser and whistle put each other away.

### Whistle

With `whistles`, whatever the player taps stops dead for 3 s, also in mid-air, and then drops from rest (`src/game/whistle.ts`). A second tap lets it go early for free.

- It works on every loose piece and on drawn shapes, but not on animals that go their own way, sleepwalkers among them.
- While it stands it is as firm as a wall. Nothing is won until it moves again, though a level can still be lost.
- A tap close to something fast counts as well. With the whistle in hand it reaches further, and nothing can be drawn by mistake (`src/components/Whistle.tsx`).

### Bellows

A fixed box with `bellows` blows one gust when something lands on it (`src/game/bellows.ts`): `reach` in metres, `force` like a fan's `push`, `left` for the nozzle at the other end. It can be turned to any `angle`.

- The gust grows with the weight and the height of the fall. A hen that falls 1.75 m gets all of it, and what is only set down no more than 0.4. Anything lighter than 1 m of line does nothing.
- They need 2.5 s to fill up again, once the weight is gone.
- The gust pushes what a fan pushes, which doesn't include the sails of a windmill.

### Fog

With `fog`, the player has so many seconds to look before fog hides the board. It comes sooner if they begin a line, and lifts as soon as things move (`src/game/fog.ts`, `render/fog.ts`).

- It is only about seeing. The simulation doesn't know about it, and the seconds are real ones.
- What the player draws, pins and hints lie on top. Lights keep it away as far as they reach (`lamp`), and where a line bumps into something, the spot clears for a moment.
- “Look again” is free and unlimited. There is no fog in replays, shared pictures and the editor.
- A level can’t have both `fog` and `placing`.

### Ink drops

A fixed ball with `inkDrop` puts so many metres of ink in the pot when anything that moves touches it (`src/game/drops.ts`). Only on levels with an `inkLimit`.

- The pot can go above where it began. The pen stops at a drop as at a wall, but a line can fall on one.
- The `ink` challenges count what was really spent.

### Where to start

With `placing`, nothing is drawn. The player puts one piece anywhere in an area and lets go (`src/game/placing.ts`, `src/components/usePlacing.ts`).

- `placing.star` is a star to touch on the way, for the third star of the level, as there are no shapes to count. `Result.shapes` is then 0 with it and 1 without (`thirdStar.ts`).
- `sketch` has lines that are there from the start (`src/game/sketch.ts`), on any level. They cost nothing and are no shapes on the count. `held` nails them up, in the middle or at both ends; without it they fall when everything starts.
- `game.place(at)` must depend on `at` alone, as only the last place before the start is kept.

### Parts and tools

The mechanics from Hop to Hens with a talent share two small frames, so that one more is a file and a line.

- **A part** (`src/game/parts.ts`) is a class with the hooks the engine calls: `before` and `after` a step, `busy`, `lost`, `stirring`, `notch` and `count`. It is built only on levels that have it.
- **A tool in hand** (`src/components/toolKit.tsx`, the list in `tools.tsx`) is a button, a key and a tap on the board. One tool is in hand at a time, and the eraser, the knife and the whistle are put away with it.
- **By keyboard:** the arrow keys go from one thing that the tool could work on to the next (left and right from side to side, up and down by height), and `Enter` taps it. With only one thing, `Enter` is enough. A scarecrow is moved about by the arrows, with `Shift` by a little; the double has every free side of a thing as a choice of its own; the gust is turned with left and right. `Esc` puts the tool away. A screen reader hears the name, which one of several, and where. A tool joins in by saying what its `choices` are (`src/components/pickByKeys.ts`). The eraser, the knife and the whistle have not joined.

### Hop

On some levels the hen can jump. Tap her (or press J) and she hops 1.6 m straight up, keeping whatever speed she had sideways, so a rolling hen sails over a gap and a standing one goes up and comes down. She needs something under her feet, rests 0.4 s between hops, and each level gives only a few: the readout under the board counts them. A hop can be your first move and starts the level. Where there is also a whistle, a tap on a hen is a hop for as long as one is left; take the whistle in hand (W) to hold her still instead. Level makers switch it on under Level → Hop and choose how many. (Rules in src/game/hop.ts: hens only, launch 5.66 m/s set not added, footing within 60° below or within 0.1 s, refused on pin/placing levels until Let go; HandTool.around lets a tool take bare taps.)

### Swap

The swap. On levels with `swaps: n` the player has a tool (button, or V) that lets two loose things change places, n times. Take it in hand, tap one thing (it gets a ring), then the other. Each keeps its own speed, spin and angle: a hen that sat still drops straight down from where a flying cannonball was, and the ball arrives at her place as fast as it flew. Only loose pieces of the level can be swapped, not what is drawn, fixed, hinged, tied, stuck with honey, held by the whistle, a bubble, a cannon, a crow or a whirlwind, and not animals with a will of their own. Walls and chicken wire don't stop a swap; a shut cage does, in both directions. If one doesn't fit at the other's place, the nearest free spot within half a metre is taken; if there is none the swap is refused with a sign and not used up. A swap sets the board going like a first shape, is part of undo and replay, and is scripted as `swap(at, a, b)`. The rules are in `src/game/swap.ts`, the tool in `src/components/Swap.tsx`, the painter in `src/game/render/swap.ts`. `npm run search -- <id> --swaps=0` shows whether a level needs it.

### Frost

Frost (levels with `frosts: n`). Take the frost (button or C) and tap a pond: all the water that hangs together freezes for 4 seconds into a solid, slippery block, level with the water as it was. Whatever is wet at that moment is held where it is: a floating bale becomes a step, a sinking stone hangs in the ice, a hen is held unharmed. What sits dry in a boat is free to climb out. A tap on the ice thaws it early and costs nothing. When it thaws, held things float or sink from rest and whatever stood on the ice falls in; a rope tied to the ice comes loose. A frost sets the board going like a first shape (not on levels with pins or a piece to place). Rising water waits while frozen and makes up for none of the time. Mud does not freeze, nothing melts the ice early, and the sleeping dog does not hear it. The dial on the ice runs down and blinks for the last 0.8 s. Engine: `src/game/frost.ts`, with the hook `pond.ice`.

### Scarecrow

The scarecrow is a tool the player puts down with a tap (button or X), before the first shape or at any time after; putting it down starts nothing. It stands 1.6 m tall, is made of straw, and scares everything within 2.5 m, through walls and floors. A fox on his round turns back where the ring begins; a fox who can't get away from it runs off for good after a second and a half; a crow takes nothing from inside the ring and leaves if his perch is in it. It needs level footing and can't go behind chicken wire. It is light: what lands on its hat or arms, or a fan, knocks it over, and a fallen scarecrow scares nobody again, which some levels ask for on purpose. Undo takes it back. In the editor a level can hand the player up to four, and a scarecrow piece with a reach of 1–6 m can stand on the board from the start, nailed down or loose. (src/game/scarecrows.ts; `game.scarecrows.scares(at)`; a golden egg is not found by a player's scarecrow.)

### Magnet ink

Magnet ink (`magnet`, key `=`) pulls iron to whatever is drawn with it: iron weights, cannonballs, buckets and keys. A line pulls with 10 m/s² per metre of its length, up to 30, from up to 4 metres away, fading like a magnet's field and measured from the nearest point of the line. Two metres of line lift a cannonball from two metres off; a dot hardly pulls. The line is pulled to the iron just as hard, and ink is light: a loose line flies to a weight and clings to it, adding its own weight, while a key jumps up to a long line. Iron that is nailed down (untick "Can move" on an iron weight, bucket or cannonball in the editor; it is drawn as a bolted plate) holds a line in place, so a line between two plates carries a hen. Magnets and magnet ink take no notice of each other, and neither do two magnet lines. A pinned or whistled line is a magnet where it stands; cut in two, each half pulls by its own length; rubbed out, it lets go. The rules and numbers are in `src/game/magnetInk.ts`.

### Growing ink

Growing ink (`sprout`) is the ink for long lines from little ink. A line keeps growing from the end where the pen came up, straight on the way its last metre pointed (nearly level or upright becomes exactly so), at 2 m/s, by three times its drawn length and six metres at most. It stops for good just short of the first thing in its way: a piece, the hen, another line, the edge, chicken wire. While it grows it hangs where it was drawn and carries what walks on it; then it falls with all its weight. Growth costs no ink and the line stays one shape. Dots and loops don't grow. Pins can be set while it grows; a cut lets the half with the bud go on. The bud shows which end grows, and dots show how far it will get. For level builders: switch on "Sprout" under Level → Ink; a line that is blocked at once behaves like plain ink, and chicken wire stops growth but not the fall. Numbers and rules are in `src/game/sprout.ts`.

### Pens

Some levels offer more than one pen, picked from a row of nibs by the buttons (P for the next, Shift+P for the one before). The thin pen draws a line half as wide and half as heavy for half the ink; it slips through narrow gaps and weighs next to nothing on scales, but it snaps in two under a hard knock, about a hen dropping 60 cm, and cracks visibly before that. Weight that is set down or rolls on never breaks it, short lines and dots never break, and each half holds from then on. The thick pen draws a line twice as wide and twice as heavy for twice the ink; it stays put where a draught blows a usual line away, but needs room for its whole width. Rope, elastic and ready-made shapes take no pen. In the editor, the pens are three checks under "Level". (Sizes in src/game/nibs.ts: 0.08 / 0.16 / 0.32 m; rules in pens.ts.)

### Triplets

A level with `panels: { n: 2 | 3, stacked? }` is cut by a solid frame into two or three small boards, side by side or one above the other. The player draws one line and it lands in the same place on every board. It is one shape and costs its ink once. It has to fit on all of them: anything solid, loose or wired off on one board stops the pen on all, and a red double ring shows where. A pin goes through every copy and counts once. Eraser, knife, fire and whistle take one copy at a time. Zones (upside down, moon) are per area, so boards can follow different rules. `floor` and the walls in conditions mean those of any small board. Not together with a mirror, ready-made shapes, a piece to place or a tall board. In the editor: Level → "Several boards, one line". (src/game/panels.ts; Pin.of, Mark.copies.)

### Rival rooster

A ball with `rival: { speed, to }` is a rooster who wants the same thing the hen does. From the first shape on he walks towards the piece `to` at `speed` metres a second; if he touches it, the level is lost ("The rooster got there first."). He walks like the chicks: over a line that lies flat, up a ramp of less than about 55°, off any edge, never higher than a step of a hand's width, and he never jumps. Whatever is taller holds him up, and he waits there until it is gone. He pushes what is lighter than a hen and not held by anything, so a stick that only stands there goes over, but a wall whose foot he stands on himself holds him for good. He is heavy enough for a button, pushes a hen along, and rides a belt. He is nobody's hen: chicks, whistles, baskets, fire and high water ignore him. A fox who gets hold of him runs off with him, and then both are gone. The module is `src/game/rival.ts` (a `Part`), the painter `src/game/render/rival.ts`; the editor kind is `rooster` (at most 2), with "Is after" and "Speed" in `RivalFields.tsx`.

### Parachute

Parachute (`chute: true` on a loose ball or box; switch "Parachute" in the editor). Folded it is a pack on her back. It opens by itself on any drop of 1.25 m or more; then she sinks at 1.5 m/s (half that on the moon) and lands softly enough for an egg, a crate, bellows or a sleeping dog. Fans and bellows push an open canopy four times as hard as a hen, a whirlwind takes its wearer at a quarter of her weight, and an updraft can hold her up. It folds when she lands, is held, or is under water. The canopy is cloth and lets things beside her through, but anything in the strip over her head tangles it, and she drops until she has come to rest. In upside-down zones it hangs below her. Rules are in `src/game/chutes.ts`, painting in `src/game/render/chute.ts`, tests in `tests/chute.test.ts`.

### Portal ink

What goes in at one portal line comes out of its partner. A line is straight, from where the pen went down to where it came up (within 6° of level or upright it becomes exactly that), and hangs there for good: nothing touches it, and it can't be pinned or cut, only rubbed out. Under half a metre it is no line and costs no ink. Lines pair in the order they are drawn, a line and its reflection in a mirror are a pair, and the partner of one that is rubbed out takes the next. A lone line does nothing and doesn't start the level; where portal ink is the only ink, the first new pair does. Whatever has its middle cross one line leaves the other as fast as it came (18 m/s at most), with its spin and its place along the line. The arrow on each line, to the right of the way the pen went, says which way: in along the arrow is out along the arrow, and the same from behind. Only loose things no longer than either line go through; what is longer, tied, pinned, held, or has no room at the other end passes as if there were no portal. Nothing goes back into the line it just left before it has touched something else, nor into the same line more than ten times (except in free play). Rules in `src/game/portals.ts`, painter in `src/game/render/portals.ts`.

### Clay ink

A clay line is soft for three seconds from when the board moves (on pin levels, from Let go). It sags under its own weight and under what lies on it, keeps that shape, and folds through gaps it is too long for; short ends hardly bend. Then it is one hard body, and weight, speed and whatever rests on it carry over without a jolt. It is dark while wet and dries pale from both ends. Fire bakes it at once; water keeps it soft for as long as any of it is wet, and a whistle stops its clock. It lands silently and gently enough for eggs while soft. At most 12 m long, always the usual pen; two ends that meet are pinched into a ring; a dot, or a wheel on a hub, is hard from the start. Pins, knots and honey keep their hold when it hardens, and both halves of a cut line go on drying. While soft it is a chain of links, like rope and elastic (`isChain` in `inks.ts`), which costs up to a millisecond a step for the longest line. Rules in `src/game/clay.ts`.

### Motor ink

What is drawn in motor ink turns about its own middle, half a turn a second, for as long as the attempt runs. A loop turns the way it was drawn; anything else clockwise if it was drawn from left to right or downwards, and the other way otherwise. Arrows show it. Dots don't turn. It is a torque with a limit and never a set speed, so nothing is pushed through a wall: it lifts two hens at its tip, whatever its size, and stalls at more. A loop drives off at about 2 m/s and gets up 30°, a stick goes end over end and climbs steps where a small wheel gets stuck, and on a pin it bats. In water a loop paddles, on a hub it drives gears and winds up gates, both halves of a cut line turn on, a whistle holds it, and its twin in a mirror turns the other way. A board where nothing but motors still turns on the spot counts as settled. Rules in `src/game/motorInk.ts`.

### Rewind

On levels with `rewinds: n` the player can send one loose thing back in time. Take the rewind (button or B) and tap it: it is back where it was three seconds ago, with the speed and spin it had then, and everything else carries on. It jumps; the way back is only drawn. Only time in which it moved counts, so there is no hurry with what lies still; what has moved for less goes back to where it began, and a second rewind goes further back. Only the place goes back: size, paint, cracks and fire stay, and what is broken or eaten does not return. What can go is what can be swapped (loose single pieces and drawn shapes), and walls and wire don't stop it. If its old place is taken, the nearest free spot within half a metre will do; if there is none, the rewind is refused and not used up. Before the start there is no past. While the tool is in hand, everything that can go shows its trail and a ghost where it would be. Rules in `src/game/rewind.ts`. `npm run search -- <id> --rewinds=0` shows whether a level needs it.

### Gust

On levels with `gusts: n` the player can have the wind blow. Take the gust (button or G) and swipe: for 0.8 s it blows that way, in a lane 1.4 m wide and 4.5 m long from where the finger came down. Only the direction counts, in steps of 15°, not how long or fast the swipe was. It can be the first move, and on a few levels wired off all over it is the only one. A tap, or a swipe inside a wall, costs nothing. While aiming, the lane is shown and the loose things in it have a bright rim; with the keyboard, left and right turn it, up and down choose what it blows at and Enter blows. It is the wind of a fan with a push of 24, run by the fans' own code in `yard.ts`, so it moves, turns and is sheltered from as a fan's is, and neither puts out a fire nor clears fog. A hen on level ground gets to about 5.4 m/s, or rises about 2 m. The lane begins half a metre behind the finger, or behind the whole of a big thing, and never beyond anything fixed. G is also the way back to the last flag, so never use `gusts` with `checkpoints`. Rules in `src/game/gusts.ts`. `npm run search -- <id> --gusts=0` shows whether a level needs it.

### Lever

A lever (`lever: { to, off? }` on a piece) stands on the board, and a tap on it (or L; `Shift`+`L` moves the ring to the next one) changes over everything it is tied to: a gate goes to its other end and waits for what is in its way, a belt turns round, a fan, magnet, windmill, motor or silo stops or starts, and a pair of lifts is held or let go. What is in `off` stands still until then. A button and a lever on the same gate or belt reverse each other, two levers on one thing cancel out, and a wired machine needs both power and the lever. Only the player can flip it; to everything on the board it is a post. Flipping it before the first shape is allowed and starts nothing. `flips: n` limits the flips of all levers together. Each lever has a colour and a sign on a square plate, with a cord to whatever it moves. Near misses count as taps unless they turn into a line. Rules in `src/game/levers.ts`, the tool in `src/components/Lever.tsx`. `npm run search -- <id> --flips=0` shows whether a level needs it.

### Double

On levels with `clones: n` the player has a tool (button or D) that makes a second one of a loose thing. Take it in hand and tap: the copy appears right beside the thing, on the side that was tapped (on top for a tap in the middle), turned the same way, as fast and spinning as much. What has sides goes by those: bales face to face, a straight line end to end. A pale ghost shows the place while the finger is down, and sliding chooses another side. Without room it goes to the nearest free spot within half a metre, also through boards up to about 0.3 m thick; if there is none, nothing is used up. It may be done before the first shape and sets nothing going. A copied line costs no ink and is no further shape, a copy can be copied, and a goal counts either of the two. What can be doubled is a list of what is allowed, `PLAIN` for pieces and `INKS` for lines in `src/game/clones.ts`: nothing alive, no eggs, baskets, carts or things that act by themselves, and nothing fixed, hinged, pinned, tied, caged or burning. Anything new is one of a kind until it is added there; portal, clay and motor lines are.

### Yoked hens

Two hens with a string between them (`yoke: { to, length, over? }` on one of the two; at most two strings on a board). It gives until it runs out, then it pulls both equally hard. It never pushes, weighs nothing and doesn't stretch. It catches on posts, ledges, drawn lines, loose planks, crates, cups, carts and mills, and presses on what it lies on with the weight of both hens; birds, loose balls, animals, grain, keys and rope ink go through it, and a line that is drawn right across it goes behind it. Over a beam two hens of the same weight stay put: the rub holds a difference of about 6%, and from 10% the heavier one sinks. With `over` the string starts thrown over whatever is nailed down between the two. Scissors, the knife and fire part it. A yoked hen doesn't fit into a burrow or a bubble and can't be swapped, and one who is whistled at holds the other. It is a joint of our own (`src/game/tether.ts`) along a path that is kept round the corners it lies on (`src/game/yokes.ts`), not a chain of links.

### Hens with a talent

A hen can be more than a hen (`talent` on her piece). **Barbell** (`heavy`) weighs five times as much: thin planks, glass, blocks of ice and lines from the thin pen give way the moment she touches them, without slowing her down, and crates break when she drops on one. All else follows from her weight. **Feather** (`feather`) weighs a tenth, about 40 cm of line. In still air she falls as fast as anybody, but wind throws her far, water holds her up, and she breaks nothing and presses no usual button. **Honey boots** (`sticky`): she stops dead on the first thing she touches, be it floor, wall, ceiling, line or gate, and clings to it for two seconds wherever it goes, with a ring round her for the time that is left. After that she is a hen like any other until she has been in the air for 0.3 s. She gets no hold on ice, grain or the fox, and a hop gets her off early. Rules in `src/game/talents.ts`; the built-in levels also make the heavy one bigger and the feather smaller, but that is up to whoever builds the level.

### Golden eggs

One level in every section hides an egg (`src/game/goldenEggs.ts`). It has no body and changes nothing (`src/game/golden.ts`).

- It is found when anything loose that belongs to the level touches it, but not by what the player draws, and it is kept if that attempt is won.
- It can’t be seen until the level has been solved once. Only the barn and the journey have them.
- To hide one, `npx tsx scripts/eggs.ts <chapter | levelId ...>` looks for places away from the usual ways. Then add a line to the list and the way there to `tests/goldenSolutions.ts`. `npm run robust -- --eggs <id>` shows whether a shaky hand can find it.

### At night

On a level with `dark: true` only what is near a light can be seen well. A light is a box with `lamp`, how far it reaches in metres, or
anything on fire (`src/game/lights.ts`).

- Nothing is hidden: in the dark everything keeps a moonlit outline, golden for what the goal is about (`render/night.ts`).
- A fox on his round won't walk into a light. The condition `lit` is true of whatever has its middle in one.

### Bosses

The last level of each chapter (`boss: true`) is harder than the rest. Those of the older chapters are in `bossesA.ts` and `bossesB.ts`. Two fields
on a fox are made for them (`src/game/foxes.ts`):

- **`cunning`:** he hops over what is in his way, if it is no bigger than he is and he has room to land.
- **`nerve`:** he runs off for good after so many hard hits, which is what the condition `fled` asks about.
  On such levels the hints wait too: the board stops when it is time for the next shape (`wait` in `src/game/hints.ts`).

### Fairground

Games without stars, behind the sign in the barn (`src/components/fair/`, with the logic in `src/fair/`). Each booth is a chunk of its own. What the
hub shows comes from the small `best.ts` files, which don't load the engine.

- **Chain reaction** (`src/fair/chain/`): one line, and points for everything that it sets off, times the number of the link in the chain.
  What each thing is worth is at the top of `score.ts`. `npx tsx scripts/chain.ts` helps to tune boards and medals (`medals.ts`). A surprise
  board is made from its number, so changing how they are made changes them all.
- **Endless climb** (`src/fair/climb/`): the hen hops by herself, and the player draws what she lands on. The ink comes back slowly. What turns
  up at which height is in `course.ts`.

- **Ink golf** (`src/fair/golf/`): two courses of nine holes, ordinary levels with a `hole` number. What counts is the metres of ink on the board
  when the hen is in her nest. Undo and restart give the ink back but cost half a metre, and no hole costs more than twice its par. The pars and
  the names for scores are in `score.ts`, the rounds under way in `book.ts`.

- **Two players** (`src/fair/duo/`): two pens, Clover and Berry, take turns on one device. The board stands still until somebody lets go.
  `duoGame.ts` is an `Attempt` in which each hand has its own ink, its own amount of it, and its own chicken wire. Whose turn it is, and what may
  be done in it, is in `turns.ts`.
  - *Side by side* (`togetherBoards.ts`): each pen can only do its own part, and both have to draw before they let go.
  - *Hen against fox* (`versusBoards.ts`, `match.ts`): the fox draws first, with less ink, and the hen last. Every board is played twice, the
    second time mirrored with the sides changed, and the first to win 3 rounds has the match. The fox can't draw above the nest, as a lid on it
    would win every round. `tests/duoBot.ts` plays both sides at random, to check that neither has it in the bag.

- **Gauntlet** (`src/fair/gauntlet/`): five levels in a row, each as hard as the last or harder, on one pot of ink and three lives. There is no undo, and every attempt that is lost or
  given up costs a life. `run.ts` has the rules and the score, and `draw.ts` which levels there can be and how full the pot is. New
  chapters join in by themselves, and then their line from the barn has to explain them. Today's five are the same for everybody.

### Journey

A road through some eighty levels for whoever doesn't know where to start (`src/game/journey.ts`). A stop is simply the id of a level, so solving it here counts in the barn as
well. What is new at a stop is worked out from the levels before it, with the list in `mechanics.ts`. A new field in a level needs a line there.
`tests/journey.test.ts` has the rules: one new thing at a time, gentle steps, and a boss at the end of each leg.

### Daily puzzle

One of the older levels with a twist: mirrored, one ink only, less ink, dots only, more chicken wire, or an egg for a hen.
Everyone has the same one on the same date, and there is no server. The code is in `src/game/daily/`.

- **`rows.ts`** is the table, one row a day from Monday 21 December 2026, over and over. `twist.ts` turns a row into a plain
  level, so the rest of the game needs to know nothing about it. The solutions are in `src/game/solutions/daily.ts`, and
  the tests play every one to three stars.
- **Adding days:** only whole weeks, and only at the end, or the puzzles of days gone by would change. The table first runs out
  on 18 April 2027. Rows added after that move the puzzles that follow.
- **Changing an old level can break its daily.** `tests/daily.test.ts` says so.
- **Days** go by the player's own calendar (`calendar.ts`). The streak is worked out from the days that were solved in time.
  A puzzle of yesterday can still be played, but doesn't count for it.
- Its stars count for nothing else: not for the totals, the hens or the feathers.

### Free play

A yard without a goal (`src/free/`, and `src/components/free/` for the screen, a chunk of its own). Everything can be dropped in, dragged,
thrown, turned and taken away, while time runs, stands still or goes slowly.

- `FreeGame` is an `Attempt`. A `Game` can't get new pieces, so every change makes a new one and moves everything over
  as it is. A mechanic that keeps something between steps needs `adopt(old, twin)` for that.
- `level.free` switches off what ends an attempt. Birds are never lost there.
- The limits are at the top of `freeGame.ts`. The boards to begin with are in `scenes.ts`.

### Level editor

"My levels" in the barn opens the editor, which is a chunk of its own (`Workshop`). Levels are painted, tried
and played by the real game. Player-made levels never earn stars.

- **Sharing:** a link holds the whole level in its `#l=` part, so there is no server. `src/editor/codec.ts`
  packs it.
- **Trust:** links and saved levels are untrusted. Everything goes through `cleanLevel` in
  `src/editor/validate.ts`, which builds a new level out of known fields and clamps every number to
  `src/editor/limits.ts`.
- **Old links must keep working:** only append to the format, and never change a `per` in `limits.ts`. The
  notes at the top of `codec.ts` explain how.
- **Adding a level or piece field:** give it a line in `limits.ts`, `validate.ts` and `codec.ts` and a control
  in `LevelPanel.tsx` or `Inspector.tsx`. A new kind of piece also needs `catalog.ts`, `handles.ts`,
  `shapes.ts` and `goals.ts`, and the sheet in `scene.ts` has to have room for its picture.

- **Boss rush** (`src/fair/rush/`): bosses already beaten in the barn, in a row against the clock. `run.ts` has the rules, the penalty and the
  medals, `draw.ts` which bosses (today's five by lot, or all of them in the order of the barn), and `store.ts` the runs and records. There is no undo
  and there are no hints; a slip costs 20 seconds. A run is saved after every boss, and new bosses join by themselves.

### Racing the best run

The inputs of the best win of each built-in level are kept (`src/game/race/`), and the "Race your best" switch plays them on a second board, painted
faintly behind the real one. That board is never more than paint: the real one doesn't know about it.

- A kept run has a fingerprint of its level, and is played through out of sight before it is shown. One that no longer wins is dropped quietly, so
  changing a level or the engine is safe.
- The store holds 1.5 million characters at most, and throws out the oldest first.
- `pace.ts` puts the shadow away on a device that can't keep up with two boards.
- Not for daily puzzles, levels that players build, or the fairground.

### Sticker book

`src/stickers/list.ts` has the stickers and what earns each. There are three ways: *proof* reads what other parts of the game have saved, so it also counts
for what was done long ago; a *tally* is a running total; and a *feat* is noticed as it happens (`feats.ts`, `sitting.ts`). `watch.ts` counts over
attempts, so that undo and replays count nothing twice. A sticker once earned is never taken away, and a new one is told on the result card, or in a small
note where there is none. Whatever saves a record that a sticker goes by calls `nudgeStickers()` afterwards. A new booth goes in the list in `saved.ts`.

### Tally board

A page of figures, behind the sign in the top left corner of the barn (`src/stats/`, `src/components/stats/`). It has a chunk of its own, without the engine.

- Whatever other parts of the game save already is read from there: stars, feathers, stickers, the daily streak, metres of ink. Only what nobody else knows is
  counted under `chicken-scratch.stats.v1`: time, tries, undos, shapes for each ink, and how it went wrong. That begins on the day a player first has this version.
- Time counts on any board, but not in the editor. It stops with the page hidden or a sheet open, and a minute after the last sign of life.
- A try begins when things start to move. Undo goes on with the same try, and replays count for nothing.
- **A new way to lose needs a line** in `CAUSES` (`store.ts`), `causeOf` (`visit.ts`), `CAUSE_TEXT` (`words.ts`) and `CAUSE_ART` (`pictures.tsx`), or it is "something else".

### Search and favourites

- The barn's sheet of all chapters has a field on top (`FindLevel.tsx`). What counts as a match, and what comes first, is in `src/game/findLevel.ts`. `/` opens the sheet with the field
  focused. Choosing a level shows its stall and doesn't start it, and a filter that hides it gives way.
- Hearts are kept as a list of level ids under `chicken-scratch.favourites.v1` (`src/game/favourites.ts`), and the save code carries them. Up to 36 of them hang on one shelf instead of
  going chapter by chapter.
- The heart sits in the goal's sign in place of a peg, so that nothing else moves. What isn't a level of the barn has none.

### Remix

`src/editor/remix.ts` makes a copy of a solved level in My levels. It goes through the editor's checks and the link format, and only a copy that
comes out just as it went in is handed over. Tall boards are the ones that don't. `tests/remix.test.ts` plays the solution of every other level on its
copy, so a new level with something the editor can't hold fails there.

### Save code

Settings can write everything a player has into a code or a file, and read one back (`src/save/`, with the format at the top of `format.ts`).
From the day it ships it is append-only, like the links.

- `carried.ts` lists every saved key: how it is checked, and how what is here and what is in the code become one. Settings of the device stay out.
  **A new key has to go in one of its two lists**, and a test fails until it does.
- Adding the same code twice must change nothing the second time, so totals are merged by taking the higher one, never by adding up.
- A load is all or nothing, keeps what was there for one Undo, and starts the page again.

### Sound board

`src/game/soundBoard.ts` lists every sound with a plain name, for the sound board in the settings. **A new sound needs a line there**, and a test
fails until it has one.

### Hen collection

`src/game/flock.ts` lists the breeds and hats and the total stars each one costs. The Golden Hen costs every
star in the game, worked out from the number of levels. The Feather cap costs feathers instead, and the Nest and the Easter Egger golden eggs. Whatever a player has earned is remembered, so adding
levels never takes a prize away. `src/game/render/hen.ts` is the only place a hen is
drawn: the board, the barn, the henhouse and the result card all use it. Breeds stay inside the collision
circle; hats may stick out slightly and are only paint.

### Saved data

Progress is saved in `localStorage` under `chicken-scratch.progress.v1`, the sound setting under
`chicken-scratch.sound.v1` and the music setting under `chicken-scratch.music.v1`. The outfit is under
`chicken-scratch.outfit.v1`, and which unlocks have been seen under `chicken-scratch.flock-seen.v1`.
Prizes earned so far are under `chicken-scratch.flock-kept.v1`, and feathers under `chicken-scratch.feathers.v1`.
Player-made levels are under `chicken-scratch.my-levels.v1`, and the last level played under
`chicken-scratch.last-level.v1`. Vibration is under `chicken-scratch.vibration.v1`; until it is set, it follows the sound
setting. Less movement is under `chicken-scratch.motion.v1`, and follows the device until it is set. (Saves made under the working title's `sketchfall.*` keys are still read.)

The days of the daily puzzle are under `chicken-scratch.daily.v1`, and the free play yard under `chicken-scratch.free.v1`. The booths of the
fairground keep their records under `chicken-scratch.chain.v1`, `chicken-scratch.climb.v1`,
`chicken-scratch.golf.v1`, `chicken-scratch.duo.v1`, `chicken-scratch.gauntlet.v1` and `chicken-scratch.rush.v1`. Whether tipping the phone tips the board is under
`chicken-scratch.tilt-phone.v1`, and the place on the journey under `chicken-scratch.journey.v1`.
Stickers and running totals are under `chicken-scratch.stickers.v1`, the best runs under `chicken-scratch.runs.v1`, and whether to race them under
`chicken-scratch.race.v1`. What there was before a save code was loaded is under `chicken-scratch.before-load.v1`. Golden eggs are under `chicken-scratch.eggs.v1`.

## Project layout

```
src/
  game/
    types.ts     level + goal data model
    engine.ts    Game class: physics world, drawing rules, pins, the order of a step (no DOM)
    stroke.ts    a finished line or dot to physics body
    conditions.ts  whether a win or lose condition is true
    buildPiece.ts  piece definition to physics body
    geometry.ts  pure line and point maths
    levels.ts    the 30 classic levels, the section list, and LEVELS (everything in play order)
    chapters/    levels for each mechanic: inks, yard, pins, thrift (ink limit), mix (ink choice), eggs, pond,
                 rope, magnets, gates, crates, burrows, honey, belts, mills, fire, chicks, eraser, sling, snips, snow, cart, seasons, tall, lifts, moon, vanish, mirror, rockets, glass, animals, flood, stamps,
                 circuits, storm, flip (upside down), grow (mushrooms), oneway, hatch, bees, molepig, tilt, vines, gears, elastic, geysers,
                 popcorn, sheep, bells, county (the last ones mixed), barnyard (all mixed), night, bossesA and bossesB
    inks.ts      how each special ink behaves
    inkPot.ts    the ink limit
    lifts.ts, moon.ts, vanish.ts, mirror.ts, rockets.ts, snaps.ts, melt.ts, flood.ts, stamps.ts, goat.ts, crow.ts, circuits.ts, storm.ts, upside.ts, mushrooms.ts,
                 oneway.ts, turnstile.ts, hatching.ts, bees.ts, mole.ts, pig.ts, tilt.ts,
                 vines.ts, climb.ts, cans.ts, elastic.ts, gears.ts, geyser.ts, popcorn.ts, herd.ts, legs.ts, bells.ts  one file per mechanic, too
    turns.ts     which way a body falls, for upside-down zones
    yard.ts      fans, trampolines and the fox
    eggs.ts      what breaks an egg
    pond.ts      floating and sinking
    rope.ts      rope ink: links, knots and coming to rest
    magnets.ts   magnets and metal
    gates.ts     buttons and gates
    crates.ts    what smashes a crate
    burrows.ts, honey.ts, belts.ts, mills.ts, fire.ts, followers.ts, eraser.ts, sling.ts, snips.ts, mud.ts,
                 snow.ts, carts.ts, lights.ts, foxes.ts, flags.ts  one file per mechanic
    joints.ts    what is pinned or tied to a line, for when it burns or is cut
    camera.ts    which part of a tall board is on screen
    knocks.ts    how hard things hit each other, for eggs and crates
    bonus.ts, bonuses.ts, feathers.ts  the extra challenges: judging them, the list, and what has been earned
    undo.ts      Attempt (a Game that remembers its inputs) and Rewinder
    playback.ts  an attempt that plays itself, for replays
    speed.ts     fast-forward
    marks.ts     shapes that are shown and not simulated, and comparing them
    hints.ts     hints in steps
    noteSpot.ts  where the opening note is in nobody's way
    daily/       the daily puzzle: its table, the twists, and which day it is
    solutions/   one known solution per level, for the hints and the tests
    whatsLeft.ts the level to continue with, and the barn's filters
    findLevel.ts, favourites.ts  looking a level up by name or number, and the hearts
    chapterGroups.ts  the chapters sorted by subject, for the overview in the barn. A new chapter needs a place in it
    journey.ts, mechanics.ts  the road through some of the levels, and what is in a level
    neighbours.ts  the previous and next level, and whether they are open
    cheer.ts     how much to celebrate, and the confetti's paths
    motion.ts    whether to keep movement that is only for show to a minimum
    flock.ts     the hen collection: breeds, hats, star costs, what is worn
    render/      canvas renderer
      theme.ts     colours, sizes and shared canvas helpers
      backdrop.ts  static layer: farmyard, chicken wire, goal markings, fixed pieces
      pieces.ts    piece outlines and skins
      hen.ts       the hen in every breed and hat
      yard.ts      fans and their wind, trampolines, the fox
      egg.ts       eggs, cracks and spills
      pond.ts      water, splashes and the dry inside of boats
      rope.ts, magnet.ts, gates.ts, crate.ts, burrow.ts, honey.ts, belts.ts, mill.ts, fire.ts, flame.ts, follower.ts, eraser.ts,
                   sling.ts, snips.ts, mud.ts, snow.ts, cart.ts, season.ts, weather.ts, tall.ts, night.ts, ...
      marks.ts     the hint's outline
      confetti.ts
      live.ts      live layer: moving pieces, ink (with its sprite cache), feedback
    audio.ts     shared audio context and saved on/off switches
    sound.ts     synthesised sound effects + haptics
    music.ts     background music player and its instruments
    tune.ts      the tune itself, as plain data
    storage.ts   progress persistence + unlock rule
  editor/      the level editor's logic, with no DOM: catalogue, edits, goals, limits, checks, link format, storage
  free/        free play's logic, with no DOM: the yard, the toys, the boards to begin with, storage
  fair/        the logic of the fairground's games, with no DOM
  save/        the save code: format, what is carried, loading and undoing a load
  stickers/    the sticker book: the stickers, what earns them, running totals
  stats/       the tally board's figures: counting tries, time and losses
  share/       the picture of a win and the words that go with it
  components/
    editor/              the level editor's screens (Workshop.tsx is the way in)
    free/                the free play screen
    fair/                the fairground: the hub and its booths
    LevelSelect.tsx      the barn
    Daily.tsx, DailyScreen.tsx, useToday.ts  the daily puzzle's sign, its game screen, and the date
    Journey.tsx, JourneyScreen.tsx, JourneyScenery.tsx, journeyPath.ts  the journey: its sign, its road and where the stops are
    ContinueSign.tsx, ChapterBar.tsx, FindLevel.tsx, LevelFilter.tsx  finding a level in the barn
    Henhouse.tsx         the hen collection
    Hen.tsx              pictures of hens outside the board
    Bonus.tsx            the extra challenge under the goal and on the win card
    InkChip.tsx          label for a level's special ink
    InkPicker.tsx        buttons to choose an ink
    InkGauge.tsx         how much ink is left
    TiltControls.tsx, useDeviceTilt.ts  tipping the board, with buttons or with the phone
    StampTray.tsx, useStamps.ts  ready-made shapes, and holding one over the board
    Eraser.tsx           the eraser's button and count
    Tall.tsx, useLookAround.ts  looking around on a tall board, and going back to a flag
    useNoteSpot.ts       keeps the opening note off the pieces
    GameScreen.tsx       one level: panel, board and keyboard shortcuts
    ResultSheet.tsx      win and loss dialogs
    Confetti.tsx         the celebration
    ShareWin.tsx, ShareDialog.tsx  sharing a win; the dialog is a chunk of its own
    PaperDialog.tsx, modal.ts  dialogs over the game
    Settings.tsx         the gear and what is behind it
    LevelNav.tsx         arrows to the previous and next level
    FastForward.tsx      the fast-forward button and key
    useReplay.ts, ReplayNote.tsx  watching a win again
    useHint.ts, HintNote.tsx  hints in steps
    useGameLoop.ts       board sizing, frame loop, painting
    gameSounds.ts        the sounds that go with what happens on the board
    useDrawingInput.ts   pointer events to strokes
    useUndo.ts           the undo button, and getting undos ready in spare time
    useSound.ts, icons.tsx
  styles/        one file per part of the screen, imported in main.tsx in an order that matters; editor.css comes
                 with the editor and share.css with the share dialog
  App.tsx, main.tsx
tests/
  solutions.ts   the solutions in src/game/solutions/
  bonusSolutions.ts  one solution per level that meets its challenge
  board.ts       a board that nothing can win, and letting it run
  replay.ts      plays a solution; shared by the tests and scripts
  stopwatch.ts   how long something takes, allowing for how busy the machine is. For every test that something is cheap
  stateOf.ts     everything there is to know about a game as text, to compare two of them
  levels.test.ts every level is solvable for 3 stars, none solves itself, drawing rules hold
  undoLevels.ts, duoFair.ts  the two that take longest, each dealt out to three test files (A, B and C) to run side by side
  mixed.test.ts  mechanics that meet on one board
  together.test.ts, jumble.ts  the newer ones, and boards with everything on them at random
  meetings.test.ts  where the newest ones meet
  *.test.ts      one file per mechanic, plus undo, sounds, the editor, the collection and the tune
scripts/
  lab.ts         replay solutions and print a trace       npm run lab -- [levelId]
  search.ts      throw random shapes at a level           npm run search -- <levelId> [tries] [line|vee|ell|zig|any] [seconds] [pins|nopins] [--ink=ice] [--shapes=2] [--bonus]
  stages.ts      the puzzles of a tall level one by one  npx tsx scripts/stages.ts <levelId> [tries] [stage]
  chain.ts       tune the chain reaction boards           npx tsx scripts/chain.ts [boardId|all] [tries]
  robust.ts      replay solutions with hand-like jitter   npm run robust -- [levelId ...] [--bonus | --eggs]
  eggs.ts        look for places to hide a golden egg     npx tsx scripts/eggs.ts <chapter|levelId ...>
```

The engine is a pure simulation with a fixed 1/60 s step. The UI feeds it pointer positions and frame
time; the tests feed it scripted strokes through the same `beginStroke / extendStroke / endStroke`
calls, so a passing test means the level is winnable with the real drawing rules.

## Difficulty tiers

`LEVELS` is grouped by tier, easiest first, and ordered gentlest to toughest inside each tier; that
order is the numbering players see. A level's tier was set from two things:

- **How many ideas it needs at once.** Easy levels need one. Expert levels need one shape to do two
  jobs (bridge *and* brake), an exact weight (too little ink falls short, too much overshoots), or
  an indirect route to the target.
- **How forgiving it is.** `npm run search` reports the share of random shapes that solve a level.
  Easy levels sit around 10-50%, Medium around 2-6%, Hard and Expert at a few percent or less, or
  they need a particular kind of shape altogether.

`npm run robust` is the sanity check on the other side: it replays every scripted solution sixteen
times with the shape nudged by up to 6 cm. A level whose solution only works to the millimetre is
luck, not difficulty, and should be retuned rather than promoted to a harder tier.

## Performance notes

- **Two canvases.** The farmyard backdrop, chicken wire, goal markings and fixed pieces are painted once per level
  and size. Only the live layer (moving pieces, ink, feedback) is repainted.
- **No work when nothing changes.** The live layer is repainted only on frames where something
  moved, a line changed, or a hold is counting. An untouched or settled board repaints zero times.
- **Fewer collision shapes per line.** Drawn lines are simplified to about a pixel of tolerance, and
  only ends and sharp corners get a rounding circle. Mass is computed once per line, not per segment.
- **Sprites for drawn shapes.** Each finished shape is rasterised once and then blitted, so paint
  cost does not grow with the number of segments. The line in progress accumulates on its own
  canvas, one segment per pointer move.
- **Smooth motion.** Physics runs at a fixed 60 Hz; rendering blends between the last two steps, so
  motion stays even on 90/120 Hz screens and when a frame arrives late.
- **React stays out of the frame loop.** The clock and hold countdown are written straight to the
  DOM; React re-renders only when status, shape count or the settled flag changes.
- **Smaller first load.** The game screen and physics engine are a separate chunk, fetched in the
  background after the level list appears. The level editor, the solutions for hints and the share dialog are
  others, fetched when they are needed.
- Canvas resolution is capped at 2x device pixels (`MAX_DPR` in `render/theme.ts`).

## Adding a level

Append an object to `CLASSIC_LEVELS` in `src/game/levels.ts`, or to a chapter in `src/game/chapters/` with
`chapter` set. Keep each chapter in order of difficulty. The board is 10 m wide and 14 m tall, floor
at `y = 0`.

```ts
{
  id: 'my-level',
  title: 'My level',
  difficulty: 'medium',                                       // easy | medium | hard | expert
  goal: 'Put the hen in the basket.',
  hint: 'One sentence that names the trick.',
  pieces: [
    { id: 'shelf', shape: { kind: 'box', w: 4, h: 0.3 }, x: 2, y: 6, fixed: true },
    { id: 'ball', shape: { kind: 'ball', r: 0.45 }, x: 3, y: 6.6, skin: 'hen' },
    { id: 'cup', shape: { kind: 'cup', w: 2.4, h: 1.7, t: 0.2 }, x: 5.3, y: 0.85, fixed: true },
  ],
  win: [{ type: 'inZone', a: 'ball', zone: 'cup.inside' }],   // all must hold...
  hold: 1,                                                    // ...for this many seconds
  lose: [{ type: 'touch', a: 'ball', b: 'floor' }],           // optional: any ends the attempt
  lost: 'The ball hit the floor.',                            // optional: message for that case
  noDraw: [{ x: 3.4, y: 0, w: 6.6, h: 14 }],                  // optional: out-of-bounds rectangles
  ink: 'bouncy',                                              // optional: bouncy | ice | balloon | rope | honey | vanish | copper | elastic | glider | echo
  inks: ['normal', 'ice'],                                    // optional, instead of ink: the player picks
  inkLimit: 6,                                                // optional: metres of line for the attempt
  water: [{ x: 0, y: 0, w: 10, h: 5 }],                       // optional: ponds
  flood: { to: 6, speed: 0.5, after: 4 },                     // optional: water that rises
  stamps: ['pole', 'dot'],                                    // optional: ready-made shapes instead of drawing
  mirror: true,                                               // optional: a mirror down the middle
  moon: true,                                                 // optional: a quarter of the weight
  storm: { every: 5 },                                        // optional: lightning strikes the highest thing
  upside: [{ x: 4, y: 0, w: 6, h: 8 }],                       // optional: where everything falls up
  tilt: 20,                                                   // optional: how far the board can be tipped
  pins: 1,                                                    // optional: how many pins the player has
  erasers: 1,                                                 // optional, not with pins: how many shapes may be rubbed out
  knives: 1,                                                  // optional: how many cuts
  whistles: 2,                                                // optional: how many times something can be held still
  fog: 6,                                                     // optional: seconds to look before the fog comes
  par: { time: 8, shapes: 1 },
}
```

Piece shapes: `ball`, `box`, `poly`, `cup` (gets a `<id>.inside` zone for free), `plank` (beam with
optional end lips) and `star` (a touch target, drawn as a kernel of corn, that shapes pass through).

Skins decide how a piece looks: `hen`, `chick` and `egg` for balls, `basket` for cups, `hay` and `glass` for boxes,
`plank` for moving wood, `timber` for wood fixed to the board. Each has a sensible default, and every
skin is painted inside the collision shape, so the outline you see is exactly what collides. Add `pivot: [x, y]` to pin
a piece so it can only rotate, e.g. a seesaw.

Conditions: `touch` (piece vs piece, `floor`, `leftWall`, `rightWall`), `inZone`, `above`, `below`,
`tilted`, `broken` (a crate, a pane or a thin plank), `melted`, `burning`, `burnt`, `lit`, `fled` (a fox), `powered`, `struck`, `hatched`, `eaten`, `grown`, `spinning`, `popped`, `rung`, and `not`. Use `'drawn'` as the target to mean "any shape the player drew".

Then add a solution to `src/game/solutions/` (`pins` lists where to tap), which the hints show as well, and run `npm test`. If you don't have one yet,
`npm run search -- my-level 500` tries random lines and prints the ones that win; the win rate is
also a rough difficulty gauge.

Last, give it a challenge in `src/game/bonuses.ts` and a solution for that in `tests/bonusSolutions.ts`. A new chapter hides a golden egg as well, and gets a stop on the journey.

A fixed ball without a skin is painted as a hen, so give it one.
