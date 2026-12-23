/*
    What the learned evaluation sees of a position: a list of numbers, each "mine minus theirs",
    so that the features of the two sides are opposite.  learned_weights.js has their weights.

    The weights are fitted on positions rebuilt from saved boards.  So the features use only the
    board, the graveyard, the scenario and whose turn it is: not the hands, the phases, nor which
    units are ordered or have moved.

    This code is hot in the AI: it runs at the end of every iteration of the search.
*/
import { hasLineOfSight } from "../lib/hexlib.js";
import { RESULT_LIGHT } from "../model/dice.js";
import { maxCloseCombatDice } from "../model/terrain.js";
import { Elephant, frightenedUnit } from "../model/units.js";

/** The order of the numbers that features() returns */
export const FEATURE_NAMES = Object.freeze([
    // --- material
    /** blocks lost by the living units, theirs minus mine */
    "blocksLost",
    /** victory banners taken, mine minus theirs */
    "banners",
    /** the square of the share of the banners needed to win */
    "bannersNearEnd",
    /** units with one block left */
    "oneBlockUnits",
    /** the strength of each unit: its close combat dice times the share of its blocks left */
    "fightingDice",
    // --- position
    /** units with two friends next to them */
    "supportedUnits",
    /** rows of the supported units from their edge of the map, up to the middle */
    "supportedAdvance",
    /** the strength of the units with an enemy unit next to them */
    "closeCombatDice",
    /** 2 for each unit that can shoot an enemy unit from where it is */
    "rangedDice",
    // --- mobility
    /** the strength of the units with a hex in front of them without a friendly unit */
    "mobility",
    /** the same, times the share of all the units that have no enemy within 2 hexes */
    "mobilityBeforeContact",
    // --- danger: for each unit, the chance that the most dangerous enemy in reach kills it
    /** for the units of the side that is not moving: the enemy can attack them now */
    "dangerEnemyMoves",
    /** for the units of the side whose turn it is: it can still save them */
    "dangerWeMove",
    // --- leaders
    "leadersAttached",
    "leadersAlone",
    /** the strength of the units with an attached leader that helps them (not elephants) */
    "leaderWithStrongUnit",
    // --- turn
    /** 1 if it is my turn, -1 if it is theirs */
    "toMove",
]);

const INDEX = Object.fromEntries(FEATURE_NAMES.map((name, i) => [name, i]));

// the row in the middle of the board: units get nothing for going beyond it, as in scoreFormation
const MIDDLE_ROW = 4;
const RANGED_DICE = 2;
// a unit with its last block does not attack: the battle back would probably kill it
const MIN_BLOCKS_TO_ATTACK = 2;

const MAX_DICE = 6;
const MAX_BLOCKS = 4;

/**
 * @param {number[]} die the probability that one die scores 0, 1, 2... hits
 * @returns {number[][]} for each number of dice and of blocks, the probability of at least as
 *   many hits as blocks
 */
function killChances(die) {
    const result = [];
    let hits = [1];
    for (let dice = 0; dice <= MAX_DICE; dice++) {
        result.push(chancesOfAtLeast(hits));
        const next = new Array(hits.length + die.length - 1).fill(0);
        hits.forEach((p, i) => die.forEach((q, j) => next[i + j] += p * q));
        hits = next;
    }
    return result;
}

/** @param {number[]} hits the probability of 0, 1, 2... hits */
function chancesOfAtLeast(hits) {
    const result = [];
    for (let blocks = 0; blocks <= MAX_BLOCKS; blocks++) {
        result.push(1 - hits.slice(0, blocks).reduce((a, b) => a + b, 0));
    }
    return result;
}

const dieHittingOn = faces => [1 - faces / 6, faces / 6];

/** An elephant hits with its target's symbol and with swords, and rolls the swords again */
function elephantDie() {
    const die = [4 / 6];
    for (let hits = 1; hits <= MAX_BLOCKS; hits++) {
        die.push((hits === 1 ? 1 / 6 : 0) + die[hits - 1] / 6);
    }
    return die;
}

/**
 * Like killChances, when the target ignores the first die that shows a symbol: an elephant the red
 * symbol of a mounted unit, a chariot the swords
 * @param {number[]} die the probability that one die scores 0, 1, 2... hits, the symbol included
 * @param {number[]} withoutSymbol the same, for the faces without the symbol: they add up to 5/6
 */
function killChancesIgnoringOne(die, withoutSymbol) {
    const result = [];
    let before = [1]; // the probability of 0, 1, 2... hits when the symbol has not come up yet
    let after = [0];  // and when it has
    const times = (hits, die) => {
        const next = new Array(hits.length + die.length - 1).fill(0);
        hits.forEach((p, i) => die.forEach((q, j) => next[i + j] += p * q));
        return next;
    };
    const plus = (a, b) => (a.length < b.length ? b : a).map((_, i) => (a[i] ?? 0) + (b[i] ?? 0));
    for (let dice = 0; dice <= MAX_DICE; dice++) {
        result.push(chancesOfAtLeast(plus(before, after)));
        after = plus(times(after, die), before.map(p => p / 6));
        before = times(before, withoutSymbol);
    }
    return result;
}

/**
 * An attack on a unit that has not enough room to retreat: each hex it cannot retreat costs it a block
 * @param {number} faces the faces of a die that hit, besides the flag
 * @param {number} dice
 * @param {number} blocks
 * @param {number} perFlag the hexes to retreat for each flag
 * @param {number} room the hexes it can retreat, less than perFlag
 * @param {number} ignored the flags it may ignore
 * @param {number} ignoredSwords 1 if it ignores the first sword that hits, or 0
 */
function killChanceWithoutRoom(faces, dice, blocks, perFlag, room, ignored, ignoredSwords) {
    let result = 0;
    for (let flags = 0; flags <= dice; flags++) {
        const lostToFlags = Math.max(0, (flags - ignored) * perFlag - room);
        for (let hits = 0; hits + flags <= dice; hits++) {
            if (hits + lostToFlags < blocks) continue;
            const others = dice - hits - flags;
            // if the ignored sword would save it, only the rolls without swords kill it
            const kills = hits - ignoredSwords + lostToFlags >= blocks ? 1 : ((faces - 1) / faces) ** hits;
            result += FACTORIAL[dice] / (FACTORIAL[hits] * FACTORIAL[flags] * FACTORIAL[others])
                * (faces / 6) ** hits * (1 / 6) ** flags * ((5 - faces) / 6) ** others * kills;
        }
    }
    return result;
}
const FACTORIAL = [1, 1, 2, 6, 24, 120, 720];

/** The same, remembering the results: there are few different cases */
const WITHOUT_ROOM = new Map();
function killChanceWithoutRoomCached(faces, dice, blocks, perFlag, room, ignored, ignoredSwords) {
    const key = faces + 6 * (dice + 7 * (blocks + 5 * (perFlag + 6 * (room + 6 * (ignored + 4 * ignoredSwords)))));
    let result = WITHOUT_ROOM.get(key);
    if (result === undefined) {
        result = killChanceWithoutRoom(faces, dice, blocks, perFlag, room, ignored, ignoredSwords);
        WITHOUT_ROOM.set(key, result);
    }
    return result;
}

const KILL_CHANCES_BY_FACES = [0, 1, 2, 3].map(faces => killChances(dieHittingOn(faces)));
const KILL_CHANCES_OF_ELEPHANT = killChances(elephantDie());
/** A mounted unit attacks an elephant: the swords do not hit; the leader's symbol may */
const KILL_CHANCES_AGAINST_ELEPHANT_BY_MOUNTED = [0, 1].map(leaderFaces =>
    killChancesIgnoringOne(dieHittingOn(1 + leaderFaces), [(5 - leaderFaces) / 6, leaderFaces / 6]));
/** Against a chariot, that ignores a sword: by the faces that hit, swords included, 2 or 3 */
const KILL_CHANCES_IGNORING_SWORD_BY_FACES = [0, 1, 2, 3].map(faces => faces < 2 ? undefined :
    killChancesIgnoringOne(dieHittingOn(faces), [(6 - faces) / 6, (faces - 1) / 6]));
const KILL_CHANCES_OF_ELEPHANT_IGNORING_SWORD = killChancesIgnoringOne(elephantDie(), [4 / 6, 1 / 6]);

/** A unit on the board, with what the features need to know of it */
class Piece {
    constructor(unit, hex, blocks, dice, sign, strengthNow) {
        this.unit = unit;
        this.hex = hex;
        this.q = hex.q;
        this.r = hex.r;
        /** 1 for my units, -1 for theirs */
        this.sign = sign;
        this.blocks = blocks;
        this.isElephant = unit instanceof Elephant;
        this.dice = dice;
        /** for the rules that ask the game for the strength at the start of the combat */
        this.strengthNow = strengthNow;
        /** what the feature list calls the strength of a unit */
        this.strength = dice * blocks / unit.initialStrength;
        /** it can battle an enemy at this distance: see battleMovement for Auxilia */
        this.reach = blocks >= MIN_BLOCKS_TO_ATTACK ? unit.battleMovement + unit.chargeMovement + 1 : 0;
        this.range = unit.weight === RESULT_LIGHT ? unit.range : 0;
        this.leaderAttached = false;
        this.leaderAdjacent = false;
        this.isSupported = false;
        /** how many hexes it can retreat for one flag; undefined until needed: see roomToRetreat */
        this.room = undefined;
        this.hasAdjacentEnemy = false;
        this.hasTarget = false;
        this.isEngaged = false;
        this.danger = 0;
    }
}

/**
 * If it has room for one flag, we suppose that it has room for more: looking further is slow
 * @returns {number} the hexes the unit can retreat for one flag, up to those it must
 */
function roomToRetreat(game, piece) {
    if (piece.room === undefined) {
        const { unit, hex } = piece;
        const paths = game.retreatPaths(hex, unit.retreatHexes, unit.side);
        // a retreat may always end on a lone friendly leader
        piece.room = paths.leaderStops.length > 0 ? unit.retreatHexes : paths.maxDistance;
    }
    return piece.room;
}

/**
 * The chance that one close combat attack eliminates the defender, who evades if that is better for him.
 * Cards, bonus close combat and the battle back are not counted.
 * @param {Game} game
 * @param {Piece} attacker
 * @param {Piece} defender
 * @param {number} distance
 * @returns {number}
 */
function killChance(game, attacker, defender, distance) {
    const standing = killChanceStanding(game, attacker, defender, distance);
    if (standing === 0 || !defender.unit.canEvade(attacker.unit) || roomToRetreat(game, defender) === 0) {
        return standing;
    }
    // against a unit that evades only its own symbol hits
    const dice = attackDice(game, attacker, defender, distance);
    return Math.min(standing, KILL_CHANCES_BY_FACES[1][dice][defender.blocks]);
}

/** The dice the attacker rolls; if it must move first, we suppose that it attacks from open ground */
function attackDice(game, attacker, defender, distance) {
    const dice = attacker.isElephant ? defender.unit.diceAgainstElephant : attacker.dice;
    const terrain = game.terrain;
    if (terrain.size === 0) return dice;
    const from = distance === 1 ? terrain.get(attacker.hex) : undefined;
    return Math.min(dice, maxCloseCombatDice(attacker.unit, from, terrain.get(defender.hex)));
}

function killChanceStanding(game, attacker, defender, distance) {
    const dice = attackDice(game, attacker, defender, distance);
    const swordsHit = attacker.unit.hitsWithSwords && defender.unit.takesSwordHits(attacker.unit);
    const ignoredSwords = swordsHit ? defender.unit.ignoredSwordHits : 0;
    const blocks = defender.blocks;
    if (attacker.isElephant) {
        const chances = !swordsHit ? KILL_CHANCES_BY_FACES[1]
            : ignoredSwords ? KILL_CHANCES_OF_ELEPHANT_IGNORING_SWORD : KILL_CHANCES_OF_ELEPHANT;
        return chances[dice][blocks];
    }
    // an attached leader moves with the unit; one in the next hex helps only if the unit stays there
    const leaderFaces = attacker.unit.hitsWithLeaderSymbols || attacker.unit.benefitsFromLeaders &&
        (attacker.leaderAttached || (distance === 1 && attacker.leaderAdjacent)) ? 1 : 0;
    if (defender.isElephant && frightenedUnit(
        { isCloseCombat: true, attacker: attacker.unit, defender: defender.unit }) === attacker.unit) {
        return KILL_CHANCES_AGAINST_ELEPHANT_BY_MOUNTED[leaderFaces][dice][blocks];
    }
    const faces = 1 + (swordsHit ? 1 : 0) + leaderFaces;
    if (defender.isElephant || roomToRetreat(game, defender) >= defender.unit.retreatHexes) {
        const chances = ignoredSwords ? KILL_CHANCES_IGNORING_SWORD_BY_FACES : KILL_CHANCES_BY_FACES;
        return chances[faces][dice][blocks];
    }
    const ignored = (defender.isSupported ? 1 : 0) + (defender.leaderAttached ? 1 : 0)
        + defender.unit.ignorableFlags({ game: defender.strengthNow, isCloseCombat: true,
            attacker: attacker.unit, defender: defender.unit });
    return killChanceWithoutRoomCached(faces, dice, blocks, defender.unit.retreatHexes, defender.room,
        ignored, ignoredSwords);
}

/**
 * @param {Game} game
 * @param {Side} side
 * @returns {number[]} in the order of FEATURE_NAMES
 */
export function features(game, side) {
    const result = new Array(FEATURE_NAMES.length).fill(0);
    const isMyTurn = game.currentSideRaw === side;
    result[INDEX.toMove] = isMyTurn ? 1 : -1;

    const bannersTaken = game.bannersLostBy(game.opposingSide(side));
    const bannersLost = game.bannersLostBy(side);
    result[INDEX.banners] = bannersTaken - bannersLost;
    result[INDEX.bannersNearEnd] =
        (bannersTaken * bannersTaken - bannersLost * bannersLost) / (game.pointsToWin * game.pointsToWin);

    let hasLeaders = false;
    game.foreachLeader((leader, hex) => {
        hasLeaders = true;
        result[game.unitAt(hex) ? INDEX.leadersAttached : INDEX.leadersAlone] += leader.side === side ? 1 : -1;
    });

    // the sums follow the order of the board, the same for both sides: rounding errors depend on
    // the order, and the features of the two sides must be exactly opposite
    const pieces = gatherPieces(game, side);
    for (const piece of pieces) lookAround(game, piece, hasLeaders, result);
    lookAtEnemies(game, pieces);

    let engaged = 0;
    for (const piece of pieces) {
        const sign = piece.sign;
        if (piece.isEngaged) engaged++;
        if (piece.hasTarget) result[INDEX.rangedDice] += sign * RANGED_DICE;
        const isItsTurn = (sign === 1) === isMyTurn;
        result[isItsTurn ? INDEX.dangerWeMove : INDEX.dangerEnemyMoves] += sign * piece.danger;
    }
    const units = pieces.length;
    result[INDEX.mobilityBeforeContact] = units === 0 ? 0 : result[INDEX.mobility] * (units - engaged) / units;
    return result;
}

function gatherPieces(game, side) {
    const pieces = [];
    // the dice of a warrior depend on its blocks: here on those of now, not of the start of a combat
    const strengthNow = { strengthAtCombatStart: unit => game.unitStrength(unit) };
    game.foreachUnit((unit, hex) => {
        const dice = unit.closeCombatDiceAgainst(undefined, strengthNow);
        pieces.push(new Piece(unit, hex, game.unitStrength(unit), dice, unit.side === side ? 1 : -1, strengthNow));
    });
    return pieces;
}

/** Adds the features that depend only on the unit and the hexes next to it */
function lookAround(game, piece, hasLeaders, result) {
    const { unit, hex, sign, r, strength } = piece;
    const side = unit.side;
    const isNorth = side === game.sideNorth;
    const forwardRow = isNorth ? r + 1 : r - 1;
    let friends = 0;
    let canAdvance = false;
    let elephantDice = 0;
    for (const next of game.neighbors(hex)) {
        const other = game.unitAt(next);
        const leader = hasLeaders ? game.leaderAt(next) : undefined;
        const isLeaderFriendly = leader !== undefined && leader.side === side;
        if (isLeaderFriendly) piece.leaderAdjacent = true;
        if (other === undefined) {
            if (isLeaderFriendly) friends++;
            if (next.r === forwardRow && !game.isImpassable(next)) canAdvance = true;
        } else if (other.side === side) {
            friends++;
        } else {
            piece.hasAdjacentEnemy = true;
            if (next.r === forwardRow) canAdvance = true;
            if (piece.isElephant) elephantDice = Math.max(elephantDice, other.diceAgainstElephant);
        }
    }
    piece.leaderAttached = hasLeaders && game.leaderAt(hex) !== undefined;

    result[INDEX.blocksLost] -= sign * (unit.initialStrength - piece.blocks);
    if (piece.blocks === 1) result[INDEX.oneBlockUnits] += sign;
    result[INDEX.fightingDice] += sign * strength;
    if (friends >= 2 && unit.canBeSupported) {
        piece.isSupported = true;
        const rowsFromHome = isNorth ? r : 2 * MIDDLE_ROW - r;
        result[INDEX.supportedUnits] += sign;
        result[INDEX.supportedAdvance] += sign * Math.min(rowsFromHome, MIDDLE_ROW);
    }
    if (piece.hasAdjacentEnemy) {
        // an elephant rolls the dice of the unit it battles
        const dice = piece.isElephant ? elephantDice : piece.dice;
        result[INDEX.closeCombatDice] += sign * dice * piece.blocks / unit.initialStrength;
    }
    if (canAdvance) result[INDEX.mobility] += sign * strength;
    if (piece.leaderAttached && unit.benefitsFromLeaders) result[INDEX.leaderWithStrongUnit] += sign * strength;
}

/** Sets the fields of the pieces that depend on the enemies further than the next hex */
function lookAtEnemies(game, pieces) {
    const mine = pieces.filter(piece => piece.sign === 1);
    const theirs = pieces.filter(piece => piece.sign === -1);
    const look = (piece, enemy, distance) => {
        if (distance <= enemy.reach) {
            piece.danger = Math.max(piece.danger, killChance(game, enemy, piece, distance));
        }
        if (distance <= piece.range && distance >= 2 && !piece.hasTarget && !piece.hasAdjacentEnemy) {
            piece.hasTarget = hasLineOfSight(enemy.hex, piece.hex,
                hex => game.blocksLineOfSight(hex, enemy.hex, piece.hex));
        }
    };
    for (const a of mine) {
        for (const b of theirs) {
            // the same as Hex.distance, which is slower because it makes a Hex
            const dq = a.q - b.q;
            const dr = a.r - b.r;
            const distance = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
            if (distance <= 2) {
                a.isEngaged = true;
                b.isEngaged = true;
            }
            look(a, b, distance);
            look(b, a, distance);
        }
    }
}

/**
 * @param {Object<string, number>} weights by feature name
 * @returns {number[]} in the order of FEATURE_NAMES
 * @throws {Error} if a feature has no weight, or a weight has no feature
 */
export function weightVector(weights) {
    const unknown = Object.keys(weights).filter(name => !FEATURE_NAMES.includes(name));
    if (unknown.length > 0) {
        throw new Error(`Weights of unknown features: ${unknown.join(", ")}`);
    }
    const missing = FEATURE_NAMES.filter(name => !Number.isFinite(weights[name]));
    if (missing.length > 0) {
        throw new Error(`Features without a weight: ${missing.join(", ")}`);
    }
    return FEATURE_NAMES.map(name => weights[name]);
}
