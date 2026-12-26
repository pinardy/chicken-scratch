import { CRACK_AT } from '../game/eggs';
import type { Game } from '../game/engine';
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
/** And for elastic with something bobbing on it. */
const TWANG_GAP = 0.35;

/** How much of everything that can be heard has happened on the board so far. */
const tally = (game: Game) => ({
  splashes: game.pond?.splashCount,
  ...game.flood?.count,
  vanished: game.vanish?.count,
  splats: game.mud?.splatCount,
  crunches: game.snow?.crunches,
  clanks: game.magnets?.clankCount,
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
  squeaks: game.carts?.squeaks,
  ...game.snips?.count,
  ...game.storm?.count,
  splits: game.crates?.splits,
  smashed: game.crates?.smashed,
  chinks: game.crates?.chinks,
  shattered: game.crates?.shattered,
  snapped: game.crates?.snapped,
  drips: game.ice?.drips,
  melted: game.ice?.melted,
  setOffs: game.followers?.setOffs,
  arrivals: game.followers?.arrivals,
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
  ...game.pigs?.count,
  bells: game.bells?.log.length,
  ...game.geysers?.count,
  ...game.herd?.count,
  ...game.vines?.count,
  ...game.cans?.count,
  ...game.beams?.count,
  hops: game.yard?.hops,
  hits: game.yard?.nerves?.hits,
  flights: game.yard?.nerves?.flights,
  ...game.hatching?.count,
  ...game.popcorn?.count,
  chipped: game.eggs?.eggs.some((e) => e.worst >= CRACK_AT),
  flags: game.flags?.reached,
  tipped: game.tilt?.count,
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
  let putted = -Infinity;
  return () => {
    const now = tally(game);
    const isNew = (what: keyof typeof now) => now[what] !== before[what];

    if (isNew('splashes')) sfx.splash(game.pond!.splashes.at(-1)!.size);
    if (isNew('ticks')) sfx.countDown();
    if (isNew('gurgles')) sfx.gurgle();
    if (isNew('gulps')) sfx.gulp();
    if (isNew('snuffed')) sfx.hiss();
    if (isNew('splats')) sfx.splat(game.mud!.splats.at(-1)!.size);
    if (isNew('crunches')) sfx.crunch();
    if (isNew('clanks')) sfx.clank(game.magnets!.clankSize);

    if (isNew('stuck')) sfx.stick();
    if (isNew('twangs') && game.time - twanged >= TWANG_GAP) {
      sfx.boing(game.ropes!.twang);
      twanged = game.time;
    }
    if (isNew('vanished')) sfx.vanish();
    if (isNew('flags')) sfx.flag();
    if (isNew('tipped')) sfx.tipBoard();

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
    if (isNew('popped')) sfx.pop();
    if (isNew('quenched')) sfx.hiss();
    if (isNew('lit')) sfx.ignite();
    else if (isNew('crackle')) sfx.crackle();

    if (isNew('thunders')) sfx.thunder();
    else if (isNew('brewed')) sfx.brew();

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

    if (isNew('bonks')) sfx.moleBonk();
    else if (isNew('peeks')) sfx.moleUp(isNew('heaves'));
    else if (isNew('trembles')) sfx.tremble();
    if (isNew('spouts')) sfx.spout();
    else if (isNew('rumbles')) sfx.rumble();
    if (isNew('bites')) sfx.munch();
    else if (isNew('meals')) sfx.snort();
    else if (isNew('oinks')) sfx.oink();
    if (isNew('barks')) sfx.bark();
    if (isNew('bleats')) sfx.baa();

    if (isNew('trickles')) sfx.pour();
    if (isNew('blooms')) sfx.bloom();
    else if (isNew('sprouts')) sfx.sprout();
    else if (isNew('rustles')) sfx.rustle();
    if (isNew('vineCuts')) sfx.snapStem();
    if (isNew('sunflowers')) sfx.sunflower();
    else if (isNew('shimmers')) sfx.shimmer();

    if (isNew('flights') || isNew('bolts') || isNew('dashes') || isNew('foxStung') || isNew('scalded')) sfx.yelp(true);
    else if (isNew('hits')) sfx.yelp(false);
    else if (isNew('hops')) sfx.leap();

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
