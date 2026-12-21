
// Information Set MCTS player, used by the browser game
export const ISMCTS_ITERATIONS = 3000;
// upper bound on thinking time per decision, so the game stays playable on slow machines
export const ISMCTS_TIME_LIMIT_MS = 5000;

/**
 * The AIs to play against, by the name in the URL (?ai=learned): settings of IsmctsPlayer.
 * The hand-made one is the default because it is more fun to play against, though the learned one wins more.
 * The learned one plays shorter rollouts, so in the same time it does about twice the iterations.  With
 * 4000 iterations it still passes up some easy kills, with 10000 it passes all the golden set.
 */
export const AI_SETTINGS = {
    handmade: { iterations: ISMCTS_ITERATIONS },
    learned: {
        evaluation: "learned", rolloutLength: 5, explorationFactor: 2.5, explorationBySpread: true,
        iterations: 10000, shallowIterations: 1000,
    },
};
export const DEFAULT_AI = "handmade";

import { Point } from "./lib/hexlib.js";
export const CARD_IMAGE_SIZE = new Point(400, 560);

