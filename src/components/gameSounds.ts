import { CRACK_AT } from '../game/eggs';
import type { Game } from '../game/engine';
import { sfx } from '../game/sound';

/** A sail is heard at most this often (s of the game's own time), however fast the mills turn. */
const SWEEP_GAP = 1.2;

/** How much of everything that can be heard has happened on the board so far. */
const tally = (game: Game) => ({
  splashes: game.pond?.splashCount,
  clanks: game.magnets?.clankCount,
  ...game.gates?.count,
  turns: game.belts?.turns,
  stuck: game.honey?.count,
  ...game.mills?.count,
  splits: game.crates?.splits,
  smashed: game.crates?.smashed,
  setOffs: game.followers?.setOffs,
  arrivals: game.followers?.arrivals,
  burrowed: game.burrows?.count,
  ...game.fires?.count,
  hops: game.yard?.hops,
  hits: game.yard?.nerves?.hits,
  flights: game.yard?.nerves?.flights,
  chipped: game.eggs?.eggs.some((e) => e.worst >= CRACK_AT),
  lost: game.status === 'lost',
});

/**
 * The noises the board makes by itself. Call the result every frame: it plays whatever is new since the last
 * time, and nothing of what had already happened when it was made, as on a board that an undo has brought back.
 */
export function gameSounds(game: Game): () => void {
  let before = tally(game);
  let swept = -Infinity;
  return () => {
    const now = tally(game);
    const isNew = (what: keyof typeof now) => now[what] !== before[what];

    if (isNew('splashes')) sfx.splash(game.pond!.splashes.at(-1)!.size);
    if (isNew('clanks')) sfx.clank(game.magnets!.clankSize);

    if (isNew('stuck')) sfx.stick();

    if (isNew('press')) sfx.press();
    else if (isNew('release')) sfx.release();
    if (isNew('open')) sfx.gate(true);
    else if (isNew('close')) sfx.gate(false);
    if (isNew('shut')) sfx.shut();
    if (isNew('turns')) sfx.turnRound();

    if (isNew('burrowed')) sfx.burrow(game.burrows!.size);

    if (isNew('jams')) sfx.jam();
    else if (isNew('sweeps') && game.status === 'running' && game.time - swept >= SWEEP_GAP) {
      sfx.sweep();
      swept = game.time;
    }

    if (isNew('smashed')) sfx.smash();
    else if (isNew('splits')) sfx.split();

    if (isNew('arrivals')) sfx.peepHome();
    else if (isNew('setOffs')) sfx.peep();
    if (isNew('popped')) sfx.pop();
    if (isNew('quenched')) sfx.hiss();
    if (isNew('lit')) sfx.ignite();
    else if (isNew('crackle')) sfx.crackle();

    if (isNew('flights')) sfx.yelp(true);
    else if (isNew('hits')) sfx.yelp(false);
    else if (isNew('hops')) sfx.hop();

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
