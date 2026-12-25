import { INK_CHOICES } from './inks';
import type { PieceDef } from './types';

/**
 * Icy roofs, shelves and slopes: fixed pieces with `coat: 'ice'`.
 *
 *  - They are as slippery as ice ink: next to nothing gets a grip on them, be it a hen, a bale or a drawn line.
 *    So hens slide down without rolling, and chicks get nowhere on foot.
 *  - What rests on ice only stays there if something holds it: a wall, a hollow, or its own shape hooked over the edge.
 *  - Honey doesn't stick to it. Ropes can be tied to it.
 *  - The coat goes over whatever the piece is made of, so `friction` and `skin` make no difference under it.
 */
export const isIcy = (def: PieceDef): boolean => def.coat === 'ice';

/** Ice all through or only on top: next to nothing gets a grip on it, and honey none at all. */
export const isSlick = (def: PieceDef): boolean => isIcy(def) || Boolean(def.melts);

/** The friction a coat gives a piece. Undefined where the piece keeps its own. */
export const coatGrip = (def: PieceDef): number | undefined => (isSlick(def) ? INK_CHOICES.ice.friction : undefined);
