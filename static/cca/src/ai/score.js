const SCORE_FOR_SUPPORTED_UNIT = 1;
const SCORE_FOR_EACH_DIE = 1;
const SCORE_FOR_POINT_OF_DAMAGE = 10;


export function scoreForDamageToUnit(game, unit, scoreforpointofdamage = SCORE_FOR_POINT_OF_DAMAGE) {
    const damage = unit.initialStrength - game.unitStrength(unit);
    return damage * scoreforpointofdamage;
}

/** Units and leaders in the graveyard: each was a victory banner for the opponent */
export function scoreForUnitsInGraveyard(game, side, scoreForUnitInGraveyard) {
    return game.graveyard.bannersLostBy(side) * scoreForUnitInGraveyard;
}

const SCORE_FOR_ATTACHED_LEADER = 20;
const SCORE_FOR_LONE_LEADER = 5;

/**
 * The benefits of the leaders still on the battlefield: an attached leader adds hits in close
 * combat, bolsters morale and allows bonus close combat; a lone leader supports adjacent units.
 * (Losing a leader costs a victory banner, which scoreForUnitsInGraveyard counts.)
 * @param {Game} game
 * @param {Side} side
 * @returns {number}
 */
export function scoreForLeaders(game, side) {
    let score = 0;
    game.foreachLeader((leader, hex) => {
        if (leader.side === side) {
            score += game.unitAt(hex) ? SCORE_FOR_ATTACHED_LEADER : SCORE_FOR_LONE_LEADER;
        }
    });
    return score;
}

export function scoreForCloseCombatDice(game, unit, hex) {
    let score = 0;
    unit.validCloseCombatTargets(hex, game).forEach(to => {
        score += unit.diceCount * SCORE_FOR_EACH_DIE;
    });
    return score;
}

export function scoreForRangedCombatDice(game, unit, hex) {
    let score = 0;
    unit.validRangedCombatTargets(hex, game).forEach(to => {
        score += (game.unitHasMoved(hex) ? 1 : 2) * SCORE_FOR_EACH_DIE;
    });
    return score;
}

export function scoreForUnitsWithSupport(game, hex) {
    let score = 0;
    if (game.isSupported(hex)) {
        score += SCORE_FOR_SUPPORTED_UNIT;
    }
    return score;
}

// Optimization: precompute the values for the backoff function
function backoffValues(number) {
    let values = [0];
    for (let i = 0; i < number; i++) {
        values.push(Math.pow(DISTANCE_VALUE_BACKOFF, i));
    }
    return values;
}
const DISTANCE_VALUE_BACKOFF = 0.2;
const SCORE_REDUCTION_FACTORS_BY_DISTANCE = backoffValues(17);
const ATTACK_PROXIMITY_SCORE_BY_ENEMY_STRENGTH = [undefined, 1000, 750, 500, 250];

/**
 * @param {Game} game
 * @param {Unit} ourUnit
 * @param {Hex} hexToBeScored
 * @returns {number}
 */
export function attackProximityScoreForHex(game, ourUnit, hexToBeScored) {
    const opponentSide = ourUnit? game.opposingSide(ourUnit.side) : game.opposingSide(game.currentSide);
    const ourUnitStrength = ourUnit? game.unitStrength(ourUnit) : 4;
    const ourUnitDiceCount = ourUnit? ourUnit.diceCount : 3;
    let result = 0;
    game.foreachUnitOfSide(opponentSide, (unit, unitHex) => {
        const distance = hexToBeScored.distance(unitHex);
        result +=
            ATTACK_PROXIMITY_SCORE_BY_ENEMY_STRENGTH[unit.initialStrength] *
            ourUnitDiceCount *
            SCORE_REDUCTION_FACTORS_BY_DISTANCE[distance];
    });
    // Make 1-strength units retreat
    if (ourUnitStrength === 1) {
        result *= -100;
    }
    return result;
}


/**
 * @param {Game} game
 * @param {Side} side
 * @returns {number}
 */
export function scoreGreedy(game, side) {
    let score = 0;
    game.foreachUnit((unit, hex) => {
        if (unit.side === side) {
            score += scoreForUnitsWithSupport(game, hex);
            score += scoreForCloseCombatDice(game, unit, hex);
            score += scoreForRangedCombatDice(game, unit, hex);
            score += attackProximityScoreForHex(game, unit, hex);
        } else {
            score += scoreForDamageToUnit(game, unit);
        }
    });
    return score;
}

/**
 * The close combat dice of a side, each unit's in proportion to the blocks it has left, times the
 * square root of its command: a side with few cards has fewer choices, and orders fewer units
 * well.  The square root is a compromise: cards count, but less than units.
 * @param {Game} game
 * @param {Side} side
 * @returns {number}
 */
export function fightingStrength(game, side) {
    const command = side === game.sideNorth ? game.scenario.commandNorth : game.scenario.commandSouth;
    let dice = 0;
    game.foreachUnitOfSide(side, unit => {
        dice += unit.diceCount * game.unitStrength(unit) / unit.initialStrength;
    });
    return dice * Math.sqrt(command);
}

// a side this much weaker than its opponent has no reason to advance
const STRENGTH_RATIO_TO_WAIT = 0.8;

/**
 * Whether a side should go and meet the enemy or let him come: 1 for a side at least as strong
 * as its opponent, down to 0 for a side that is much weaker, which is better off in its line.
 * @param {Game} game
 * @param {Side} side
 * @returns {number} in [0, 1]
 */
export function eagernessToAdvance(game, side) {
    const theirs = fightingStrength(game, game.opposingSide(side));
    if (theirs === 0) return 1;
    const ratio = fightingStrength(game, side) / theirs;
    return Math.max(0, Math.min(1, (ratio - STRENGTH_RATIO_TO_WAIT) / (1 - STRENGTH_RATIO_TO_WAIT)));
}

/**
 * How much a side must open the battle itself, even at the cost of some order in its line: 1 when it
 * is strong enough to advance and its opponent, much weaker, has no reason to come; 0 when the
 * opponent is at least half eager: between sides nearly as strong, as in Akragas, the line matters more.
 * @param {Game} game
 * @param {Side} side
 * @returns {number} in [0, 1]
 */
export function needToOpenTheBattle(game, side) {
    return eagernessToAdvance(game, side) * Math.max(0, 1 - 2 * eagernessToAdvance(game, game.opposingSide(side)));
}

/**
 * How much of the battle is still maneuver: 1 while no unit has an enemy within 2 hexes, 0 when
 * every unit has one.  Formation matters most before the lines meet.
 * @param {Game} game
 * @returns {number} in [0, 1]
 */
export function shareOfUnitsNotEngaged(game) {
    const units = [];
    game.foreachUnit((unit, hex) => units.push([unit, hex]));
    if (units.length === 0) return 1;
    const free = units.filter(([unit, hex]) =>
        !units.some(([other, otherHex]) => other.side !== unit.side && hex.distance(otherHex) <= 2));
    return free.length / units.length;
}

// the row in the middle of the board: units get nothing for going beyond it
const MIDDLE_ROW = 4;

// a unit gets nothing for being further ahead of the average of its side than this many rows
const MAX_ROWS_AHEAD = 1;

/**
 * How well a side is deployed, compared to its opponent: its units should stay together, and
 * advance together to the middle of the board if the side is strong enough.  A supported unit,
 * next to two friends, may ignore a flag.
 * @param {Game} game
 * @param {Side} ourSide
 * @param {number} supportValue for each supported unit
 * @param {Map<Side, number>} advanceValues for each row a supported unit of that side is away from its edge
 *   of the board, up to the middle.  With 0 the AI sits in its starting line, which is fully supported.
 * @param {Map<Side, number>} looseAdvanceValues the same for an unsupported unit of that side, for the rows up
 *   to MAX_ROWS_AHEAD of the average of its side.  With 0 a side hardly leaves its starting line: few cards move
 *   all of it, and the first units to go would lose the points of all their rows.
 * @returns {number}
 */
export function scoreFormation(game, ourSide, supportValue, advanceValues, looseAdvanceValues) {
    const theirSide = game.opposingSide(ourSide);
    const formationOf = side =>
        formationOfSide(game, side, supportValue, advanceValues.get(side), looseAdvanceValues.get(side));
    return formationOf(ourSide) - formationOf(theirSide);
}

function formationOfSide(game, side, supportValue, advanceValue, looseAdvanceValue) {
    const units = [];
    let totalRows = 0;
    game.foreachUnitOfSide(side, (unit, hex) => {
        const rowsFromHome = side === game.sideNorth ? hex.r : 2 * MIDDLE_ROW - hex.r;
        const rows = Math.min(rowsFromHome, MIDDLE_ROW);
        totalRows += rows;
        units.push([rows, game.isSupported(hex)]);
    });
    const maxLooseRows = totalRows / units.length + MAX_ROWS_AHEAD;
    let score = 0;
    for (const [rows, isSupported] of units) {
        score += isSupported ? supportValue + advanceValue * rows :
            looseAdvanceValue * Math.min(rows, maxLooseRows);
    }
    return score;
}

/**
 * @param {Game} game
 * @param {Side} ourSide
 * @returns {number}
 */
export function scoreMcts(game, ourSide= game.currentSide) {
    const scoreforpointofdamage = 10;
    const scoreForUnitInGraveyard = 200;
    let score = 0;
    game.foreachUnit((unit, hex) => {
        if (unit.side === ourSide) {
            score -= scoreForDamageToUnit(game, unit, scoreforpointofdamage);
        } else {
            score += scoreForDamageToUnit(game, unit, scoreforpointofdamage);
        }
    });
    const theirSide = game.opposingSide(ourSide);
    score -= scoreForUnitsInGraveyard(game, ourSide, scoreForUnitInGraveyard);
    score += scoreForUnitsInGraveyard(game, theirSide, scoreForUnitInGraveyard);
    score += scoreForLeaders(game, ourSide);
    score -= scoreForLeaders(game, theirSide);
    if (game.isTerminal()) {
        score *= 0.5;
    }
    return score;
}
