/*
    Written by script/fit_evaluation.js: do not edit by hand.

    The weights of the learned evaluation, in logits for each unit of the raw feature: the sum of
    weight * feature is the logit of the probability of winning.  See features.js for the features.

    Fitted on 2026-12-20, on 40000 positions of games of the AI against itself:
    2000 of akragas, 2000 of bagradas, 300 iterations per decision, penalty 0.003,
    threat share 0.25 (see THREATS in the script).
    Log loss on 800 test games, when fitted on the others: 0.5209; the hand-made score has 0.5305.
*/
export const LEARNED_WEIGHTS = {
    blocksLost: 0.0428755,
    banners: 0.347243,
    bannersNearEnd: 2.26454,
    oneBlockUnits: -0.0251565,
    fightingDice: 0.0135053,
    supportedUnits: 0.0278571,
    supportedAdvance: -0.00712767,
    closeCombatDice: 0.0396338,
    rangedDice: 0.00483932,
    mobility: 0.0125676,
    mobilityBeforeContact: -0.0173775,
    dangerEnemyMoves: -0.0982047,
    dangerWeMove: -0.0879399,
    leadersAttached: 0.133396,
    leadersAlone: 0.273348,
    leaderWithStrongUnit: 0.0790963,
    toMove: 0.0588185,
};
