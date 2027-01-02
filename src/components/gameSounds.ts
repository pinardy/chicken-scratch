import { CRACK_AT } from '../game/eggs';
import type { Game } from '../game/engine';
import { fogOf } from '../game/fog';
import { sfx } from '../game/sound';

/** A sail is heard at most this often (s of the game's own time), however fast the mills turn. */
const SWEEP_GAP = 1.2;
/** The same for the axle of a cart. */
const AXLE_GAP = 0.8;
/** And for the wheels of lifts. */
const CREAK_GAP = 0.5;
/** And for the beam of a pair of scales. */
const SWAY_GAP = 0.6;
/** And for things that slip through a one-way platform: a rope does so link by link. */
const SLIP_GAP = 0.3;
/** At most this many bells at a time. */
const MOST_RINGS = 4;
/** And for the putts of a tractor's engine, however fast it goes. */
const PUTT_GAP = 0.16;
/** At most this many dominoes at a time, and this far apart (s). */
const MOST_CLACKS = 3;
const CLACK_GAP = 0.055;
/** Something soft or loud is heard to knock at most this often. */
const KNOCK_GAP = 0.12;
/** And for elastic with something bobbing on it. */
const TWANG_GAP = 0.35;
/** And for the wheel of a gondola. */
const WHIRR_GAP = 0.3;
/** As do a few motors, and a motor that is held up and lets go and is held up again. */
const PURR_GAP = 0.22;
const STALL_GAP = 2;

/** How much of everything that can be heard has happened on the board so far. */
const tally = (game: Game) => ({
  splashes: game.pond?.splashCount,
  ...game.flood?.count,
  vanished: game.vanish?.count,
  echoed: game.echoes?.count,
  ...game.gliders?.count,
  splats: game.mud?.splatCount,
  plops: game.jellies?.plops,
  crunches: game.snow?.crunches,
  clanks: game.magnets?.clankCount,
  pulledIn: game.planets?.entries,
  ...game.gates?.count,
  ...game.circuits?.count,
  turns: game.belts?.turns,
  stuck: game.honey?.count,
  ...game.ropes?.count,
  ...game.mills?.count,
  ...game.gears?.count,
  ...game.tractors?.count,
  ...game.lifts?.count,
  ...game.scales?.count,
  ...game.turnstiles?.count,
  ...game.oneways?.count,
  ...game.paint?.count,
  ...game.keys?.count,
  ...game.drops?.count,
  squeaks: game.carts?.squeaks,
  ...game.snips?.count,
  ...game.placing?.count,
  ...game.whistles?.count,
  ...game.storm?.count,
  ...game.daynight?.count,
  splits: game.crates?.splits,
  smashed: game.crates?.smashed,
  chinks: game.crates?.chinks,
  shattered: game.crates?.shattered,
  snapped: game.crates?.snapped,
  drips: game.ice?.drips,
  melted: game.ice?.melted,
  setOffs: game.followers?.setOffs,
  arrivals: game.followers?.arrivals,
  turnsRound: game.walkers?.turns,
  burrowed: game.burrows?.count,
  ...game.mushrooms?.count,
  ...game.fires?.count,
  fizzes: game.rockets?.count.fizzed,
  launches: game.rockets?.count.launched,
  bangs: game.rockets?.count.burst,
  ...game.goats?.count,
  ...game.crows?.count,
  ...game.bees?.count,
  ...game.moles?.count,
  ...game.cannons?.count,
  ...game.pigs?.count,
  bells: game.bells?.log.length,
  toppled: game.dominoes?.count,
  ...game.geysers?.count,
  ...game.bubbles?.count,
  ...game.whirls?.count,
  ...game.bellows?.count,
  ...game.herd?.count,
  ...game.hush?.count,
  ...game.vines?.count,
  ...game.cans?.count,
  ...game.beams?.count,
  ...game.airships?.count,
  ...game.zip?.count,
  ...game.silos?.count,
  hops: game.yard?.hops,
  hits: game.yard?.nerves?.hits,
  flights: game.yard?.nerves?.flights,
  ...game.hatching?.count,
  ...game.popcorn?.count,
  chipped: game.eggs?.eggs.some((e) => e.worst >= CRACK_AT),
  flags: game.flags?.reached,
  tipped: game.tilt?.count,
  fogged: fogOf(game)?.isIn,
  goldenEgg: game.golden?.foundAt != null,
  ...game.hops?.count,
  ...game.swaps?.count,
  ...game.frosts?.count,
  ...game.scarecrows?.count,
  ...game.magnetInk?.count,
  ...game.sprouts?.count,
  ...game.pens?.count,
  ...game.panels?.count,
  ...game.rivals?.count,
  ...game.chutes?.count,
  ...game.portals?.count,
  ...game.clay?.count,
  ...game.motors?.count,
  ...game.rewinds?.count,
  ...game.gusts?.count,
  ...game.levers?.count,
  ...game.clones?.count,
  ...game.yokes?.count,
  ...game.talents?.count,
  lost: game.status === 'lost',
});

/**
 * The noises the board makes by itself. Call the result every frame: it plays whatever is new since the last
 * time, and nothing of what had already happened when it was made, as on a board that an undo has brought back.
 */
export function gameSounds(game: Game): () => void {
  let before = tally(game);
  let swept = -Infinity;
  let squeaked = -Infinity;
  let creaked = -Infinity;
  let swayed = -Infinity;
  let slipped = -Infinity;
  let twanged = -Infinity;
  let whirred = -Infinity;
  let putted = -Infinity;
  let knocked = -Infinity;
  let purred = -Infinity;
  let stalled = -Infinity;
  return () => {
    const now = tally(game);
    const isNew = (what: keyof typeof now) => now[what] !== before[what];

    if (isNew('splashes')) sfx.splash(game.pond!.splashes.at(-1)!.size);
    if (isNew('ticks')) sfx.countDown();
    if (isNew('gurgles')) sfx.gurgle();
    if (isNew('gulps')) sfx.gulp();
    if (isNew('snuffed')) sfx.hiss();
    if (isNew('splats')) sfx.splat(game.mud!.splats.at(-1)!.size);
    if (isNew('dropsTaken')) sfx.topUp();
    if (isNew('plops')) sfx.plop(game.jellies!.plop);
    if (isNew('crunches')) sfx.crunch();
    if (isNew('pulledIn')) sfx.pullIn(game.planets!.entrySize);
    if (isNew('clanks')) sfx.clank(game.magnets!.clankSize);

    if (isNew('stuck')) sfx.stick();
    if (isNew('twangs') && game.time - twanged >= TWANG_GAP) {
      sfx.boing(game.ropes!.twang);
      twanged = game.time;
    }
    if (isNew('vanished')) sfx.vanish();
    if (isNew('echoed')) sfx.echo();
    if (isNew('takeOffs')) sfx.glide();
    if (isNew('abouts')) sfx.about();
    if (isNew('goldenEgg')) sfx.goldenEgg();
    if (isNew('flags')) sfx.flag();
    if (isNew('tipped')) sfx.tipBoard();
    if (isNew('fogged') && fogOf(game)!.isIn) sfx.fogIn();

    if (isNew('press')) sfx.press();
    else if (isNew('release')) sfx.release();
    if (isNew('open')) sfx.gate(true);
    else if (isNew('close')) sfx.gate(false);
    if (isNew('shut')) sfx.shut();
    if (isNew('turns')) sfx.turnRound();

    if (isNew('shorts')) sfx.shortOut();
    else if (isNew('powerUps')) sfx.powerUp();
    else if (isNew('powerDowns')) sfx.powerDown();

    if (isNew('burrowed')) sfx.burrow(game.burrows!.size);
    if (isNew('swelled')) sfx.swell();
    if (isNew('shrunk')) sfx.shrink();

    if (isNew('meshes')) sfx.meshUp();
    else if (isNew('mounts')) sfx.mountUp();
    if (isNew('ratchets') && game.status === 'running') sfx.windUp();
    if (isNew('jams') || isNew('stalls')) sfx.jam();
    else if (isNew('sweeps') && game.status === 'running' && game.time - swept >= SWEEP_GAP) {
      sfx.sweep();
      swept = game.time;
    }

    if (isNew('engineStarts')) sfx.crank();
    else if (isNew('engineStops')) sfx.conk();
    else if (isNew('putts') && game.status === 'running' && game.time - putted >= PUTT_GAP) {
      sfx.putter();
      putted = game.time;
    }
    if (isNew('squeaks') && game.status === 'running' && game.time - squeaked >= AXLE_GAP) {
      sfx.axle();
      squeaked = game.time;
    }
    if (isNew('creaks') && game.status === 'running' && game.time - creaked >= CREAK_GAP) {
      sfx.creak();
      creaked = game.time;
    }
    if (isNew('dings')) sfx.trueUp();
    else if (isNew('groans') && game.status === 'running' && game.time - swayed >= SWAY_GAP) {
      sfx.sway();
      swayed = game.time;
    }
    if (isNew('clicks') && game.status === 'running') sfx.ratchet();
    if (isNew('passed') && game.status === 'running' && game.time - slipped >= SLIP_GAP) {
      sfx.slipThrough();
      slipped = game.time;
    }
    // Scissors that cut its rope can be heard already.
    if (isNew('parted') && !isNew('snipped')) sfx.part();
    if (isNew('snipped')) sfx.cut();
    else if (isNew('snaps')) sfx.snip();
    else if (isNew('quivers')) sfx.tick();

    if (isNew('smashed')) sfx.smash();
    else if (isNew('splits')) sfx.split();
    if (isNew('shattered')) sfx.shatter();
    else if (isNew('chinks')) sfx.chink();
    if (isNew('snapped')) sfx.snapPlank();
    if (isNew('melted')) sfx.meltedAway();
    else if (isNew('drips')) sfx.drip();

    if (isNew('hatched')) sfx.hatch();
    else if (isNew('pecks')) sfx.pip();
    if (isNew('corns')) sfx.popCorn();
    else if (isNew('sizzles')) sfx.sizzle();
    if (isNew('arrivals')) sfx.peepHome();
    else if (isNew('setOffs')) sfx.peep();
    if (isNew('turnsRound') && game.status === 'running' && !game.walkers!.idle) sfx.mumble();
    if (isNew('popped')) sfx.pop();
    if (isNew('quenched')) sfx.hiss();
    if (isNew('lit')) sfx.ignite();
    else if (isNew('crackle')) sfx.crackle();

    if (isNew('heatUps')) sfx.fillCloth();
    else if (isNew('coolDowns') && game.status === 'running') sfx.airSigh();

    if (isNew('thunders')) sfx.thunder();
    else if (isNew('brewed')) sfx.brew();

    if (isNew('dusks')) sfx.crickets();
    else if (isNew('dawns')) sfx.cockcrow();

    if (isNew('bangs')) sfx.bang();
    if (isNew('launches')) sfx.whoosh();
    else if (isNew('fizzes')) sfx.fizz();

    if (isNew('butts')) sfx.butt();
    else if (isNew('grumbles')) sfx.bleat();
    if (isNew('caws')) sfx.caw();
    else if (isNew('grabs') || isNew('letGos')) sfx.flap();

    if (isNew('swarms')) sfx.swarm();
    else if (isNew('swarmHums')) sfx.hum();
    if (isNew('swarmed')) sfx.cluck();

    if (isNew('bells')) {
      const { log, tune } = game.bells!;
      // Once the tune is over it is played back, and whatever rolls into a bell by then had better not join in.
      const rings = log.slice(before.bells).filter((r) => game.status === 'running' || !tune.length || r.verdict !== 'plain');
      // While time flies there can be several since the last time. They come one after the other, as they did on the board.
      rings.slice(-MOST_RINGS).forEach((r, i) => sfx.bell(r.note, r.hard, i * 0.1, r.verdict === 'wrong'));
    }

    if (isNew('toppled')) {
      const n = now.toppled!;
      // Each has a note of its own, a step up from the last. Of many at once the last are heard, so that the run gets where it is going.
      const fresh = Math.min(MOST_CLACKS, Math.max(0, n - before.toppled!));
      for (let i = 0; i < fresh; i++) sfx.clack(n - fresh + 1 + i, i * CLACK_GAP);
    }
    if (isNew('bonks')) sfx.moleBonk();
    else if (isNew('peeks')) sfx.moleUp(isNew('heaves'));
    else if (isNew('trembles')) sfx.tremble();
    if (isNew('booms')) sfx.boom();
    else if (isNew('primed')) sfx.fizz();
    if (isNew('rammed')) sfx.ram();
    if (isNew('spouts')) sfx.spout();
    else if (isNew('rumbles')) sfx.rumble();
    if (isNew('whirlUps')) sfx.whirlUp();
    if (isNew('whirlDowns')) sfx.whirlDown();
    if (isNew('whirlBumps')) sfx.whirlBump();
    if (isNew('gusts')) sfx.gust();
    if (isNew('sighs')) sfx.sigh();
    if (isNew('refills')) sfx.breatheIn();
    if (isNew('bubblesBurst')) sfx.burstBubble();
    if (isNew('bubblesFilled')) sfx.fillBubble();
    else if (isNew('bubblesBlown')) sfx.blowBubble();
    if (isNew('bites')) sfx.munch();
    else if (isNew('meals')) sfx.snort();
    else if (isNew('oinks')) sfx.oink();
    if (isNew('barks')) sfx.bark();
    if (isNew('bleats')) sfx.baa();

    if (isNew('clunks')) sfx.buffer();
    else if (isNew('clips') && game.status === 'running') sfx.hookOn();
    else if (isNew('whirrs') && game.status === 'running' && game.time - whirred >= WHIRR_GAP) {
      sfx.whirr();
      whirred = game.time;
    }

    if (isNew('painted')) sfx.daub();
    if (isNew('washed')) sfx.rinse();
    if (isNew('refused') && game.status === 'running') sfx.lidShut();
    if (isNew('doorsOpened')) sfx.unlock();
    if (isNew('halts')) sfx.toot();
    else if (isNew('setsFree')) sfx.tootOff();
    if (isNew('cagesOpened')) sfx.springCage();
    if (isNew('rattled') && game.status === 'running') sfx.rattle();
    if (isNew('knocks') && game.time - knocked >= KNOCK_GAP) {
      sfx.knock(Math.min(1, game.hush!.rings.at(-1)!.loud / 8));
      knocked = game.time;
    }
    if (isNew('woofs')) sfx.bark();
    else if (isNew('stirs')) sfx.stir();
    // Once everything has settled he goes on in silence.
    else if (isNew('snores') && game.status === 'running' && game.settledFor < 1.4) sfx.snore();

    if (isNew('trickles')) sfx.pour();
    if (isNew('grainRuns') && game.status === 'running') sfx.grainRun(game.silos!.stream);
    if (isNew('blooms')) sfx.bloom();
    else if (isNew('sprouts')) sfx.sprout();
    else if (isNew('rustles')) sfx.rustle();
    if (isNew('vineCuts')) sfx.snapStem();
    if (isNew('starsCaught')) sfx.starOnTheWay();
    if (isNew('sunflowers')) sfx.sunflower();
    else if (isNew('shimmers')) sfx.shimmer();

    if (isNew('flights') || isNew('bolts') || isNew('dashes') || isNew('foxStung') || isNew('scalded')) sfx.yelp(true);
    else if (isNew('hits')) sfx.yelp(false);
    else if (isNew('hops')) sfx.leap();

    // What the parts that came in together sound like: each has a place of its own here, under its name.
    // ---- hop
    if (isNew('henHops')) sfx.henHop();

    // ---- swap
    if (isNew('swapped')) sfx.swap();

    // ---- frost
    if (isNew('freezes')) sfx.freeze();
    else if (isNew('thaws')) sfx.thaw();

    // ---- scarecrow
    if (isNew('scarecrowsPut')) sfx.scarecrow();
    if (isNew('scarecrowsDown')) sfx.strawFall();
    if (isNew('foxesShooed')) sfx.yelp(true);

    // ---- magnet ink
    if (isNew('inkClanks')) sfx.clank(game.magnetInk!.clankSize);

    // ---- growing ink
    if (isNew('shoots')) sfx.shootUp();
    else if (isNew('stretches')) sfx.growOn(game.sprouts!.count.stretches);
    if (isNew('fullGrown')) sfx.leafOut();

    // ---- pens
    if (isNew('lineSnaps')) sfx.snapLine();
    else if (isNew('lineCracks')) sfx.crackLine();

    // ---- triplets
    if (isNew('copied')) sfx.copied(game.panels!.cut.n - 1);

    // ---- rival rooster
    if (isNew('rivalSnatched')) sfx.squawk();
    else if (isNew('rivalCrows')) sfx.gloat();
    else if (isNew('rivalStruts')) sfx.strut();

    // ---- parachute
    if (isNew('chuteOpens')) sfx.chuteOpen();
    if (isNew('chuteFolds') && game.status === 'running') sfx.chuteFold();

    // ---- portal ink
    if (isNew('portalPasses')) sfx.portalPass(game.portals!.size);
    else if (isNew('portalPairs')) sfx.portalPair();

    // ---- clay ink
    if (isNew('clayBakes')) sfx.clayBaked();
    else if (isNew('clayDries')) sfx.clayHard();

    // ---- motor ink
    if (isNew('motorStalls') && game.status === 'running' && game.time - stalled >= STALL_GAP) {
      sfx.motorStall();
      stalled = game.time;
    }
    // Once everything else has settled they turn in silence.
    else if (isNew('motorPutts') && game.status === 'running' && game.settledFor < 1.4 && game.time - purred >= PURR_GAP) {
      sfx.motorPurr(game.motors!.count.motorPutts);
      purred = game.time;
    }

    // ---- rewind
    if (isNew('sentBack')) sfx.tapeBack();

    // ---- gust
    if (isNew('swipedWinds')) sfx.rushBy();

    // ---- lever
    if (isNew('leverFlips')) sfx.lever();

    // ---- double
    if (isNew('doubled')) sfx.doublePop();

    // ---- yoked hens
    if (isNew('yokesParted')) sfx.yokePart();
    else if (isNew('yokeTugs')) sfx.yokeTug();

    // ---- talents
    if (isNew('bootClings')) sfx.bootCling();
    if (isNew('bootPops') && game.status === 'running') sfx.bootPop();
    if (isNew('heavyThuds')) sfx.heavyThud();

    // The knock that breaks an egg has a sound of its own.
    if (isNew('chipped') && game.status === 'running') sfx.chip();
    if (isNew('lost')) {
      if (game.eggs?.spill) sfx.crack();
      else if (game.fires?.scorched) sfx.singe();
      else sfx.lose();
    }
    before = now;
  };
}
