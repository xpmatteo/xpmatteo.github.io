/*
    The elephant rules that act on other pieces (rules, Elephant Combat and Elephant Retreat):

    - Sword re-roll: each die of an elephant that scores a sword hit in close combat is rolled
      again, while it keeps rolling swords; hits and retreats are applied after the re-rolls.
    - Rampage: an elephant that must retreat (and survives its hits) first rolls 2 dice for
      every adjacent hex with a unit or a lone leader, friend or foe: a unit loses one block for
      each die of its type symbol; a helmet kills a lone leader, who otherwise evades.
    - Blocked retreat: if units, or a lone enemy leader, block its retreat towards its side,
      the elephant stops and loses no blocks: each unit in the way loses one block for each hex
      the elephant could not retreat, and an enemy leader in the way is removed (a banner).
*/
import { RESULT_LEADER, RESULT_SWORDS } from "./dice.js";
import { BlockedRetreatEvent, LeaderKilledEvent, RampageEvent, RetreatLossEvent, UnitKilledEvent } from "./events.js";
import { checkLeaderOfDamagedUnit, handleLeaderOfEliminatedUnit, startLeaderEvade } from "./leader_combat.js";

/**
 * Rolls the dice of an elephant in close combat, re-rolling the swords
 * @param {Game} game
 * @param {number} diceCount
 * @returns {{diceResults: DiceResult[], rerollRounds: number[]}} all the dice, the re-rolls at
 *   the end, and how many dice each round of re-rolls rolled
 */
export function rollWithSwordRerolls(game, diceCount) {
    const diceResults = game.roll(diceCount);
    const rerollRounds = [];
    let swords = diceResults.filter(r => r === RESULT_SWORDS).length;
    while (swords > 0) {
        const again = game.roll(swords);
        diceResults.push(...again);
        rerollRounds.push(again.length);
        swords = again.filter(r => r === RESULT_SWORDS).length;
    }
    return { diceResults, rerollRounds };
}

/**
 * The elephant in elephantHex rampages over the units and lone leaders next to it, in the
 * fixed order of the neighbors; it stops as soon as a side has won, so that it cannot cause a
 * draw.  Leaders that must evade get their phases pushed: call this after pushing the phase of
 * the elephant's retreat, so that they evade before it.
 * @param {Game} game
 * @param {Hex} elephantHex
 * @returns {GameEvent[]}
 */
export function rampage(game, elephantHex) {
    const elephant = game.unitAt(elephantHex);
    const events = [];
    for (const hex of game.neighbors(elephantHex)) {
        if (game.isTerminal()) break;
        const unit = game.unitAt(hex);
        if (unit) {
            events.push(...trampleUnit(game, elephant, elephantHex, unit, hex));
        } else if (game.leaderAt(hex)) {
            events.push(...trampleLeader(game, elephant, elephantHex, hex));
        }
    }
    return events;
}

function trampleUnit(game, elephant, elephantHex, unit, hex) {
    const diceResults = game.roll(2);
    const damage = Math.min(unit.calculateDamage(diceResults, false), game.unitStrength(unit));
    const events = [new RampageEvent(elephant, elephantHex, unit, hex, diceResults, damage)];
    events.push(...damageUnit(game, unit, hex, damage));
    return events;
}

function trampleLeader(game, elephant, elephantHex, hex) {
    const leader = game.leaderAt(hex);
    const diceResults = game.roll(2);
    const events = [new RampageEvent(elephant, elephantHex, leader, hex, diceResults, 0)];
    if (diceResults.includes(RESULT_LEADER)) {
        game.killLeader(hex);
        events.push(new LeaderKilledEvent(hex, leader));
        return events;
    }
    return events.concat(startLeaderEvade(game, hex));
}

/**
 * The unit loses blocks: its attached leader, if any, makes the casualty check
 * @returns {GameEvent[]} the events of the elimination and of the leader, not of the damage
 */
function damageUnit(game, unit, hex, damage) {
    if (damage === 0) return [];
    const events = [];
    const eliminated = damage >= game.unitStrength(unit);
    if (!eliminated) {
        events.push(...checkLeaderOfDamagedUnit(game, hex));
    }
    game.damageUnit(unit, damage);
    if (eliminated) {
        events.push(new UnitKilledEvent(hex, unit));
        events.push(...handleLeaderOfEliminatedUnit(game, hex));
    }
    return events;
}

/**
 * Where the elephant may end its retreat, with the hexes of retreat it could not make from
 * there.  A lone friendly leader stops the retreat.  Empty if it cannot move at all.
 * @param {Game} game
 * @param {Hex} elephantHex
 * @param {number} distance the hexes it must retreat
 * @param {Side} side
 * @returns {{hex: Hex, blocked: number}[]}
 */
export function elephantRetreatDestinations(game, elephantHex, distance, side) {
    const paths = game.retreatPaths(elephantHex, distance, side);
    const stops = (paths.leaderStops || []).map(([hex]) => ({ hex, blocked: 0 }));
    if (paths.maxDistance === distance) {
        return paths[distance].map(hex => ({ hex, blocked: 0 })).concat(stops);
    }
    if (stops.length > 0) {
        return stops;
    }
    if (paths.maxDistance === 0) {
        return [];
    }
    return paths[paths.maxDistance].map(hex => ({ hex, blocked: distance - paths.maxDistance }));
}

/**
 * The elephant in elephantHex could not retreat the last `blocked` hexes.  If units or a lone
 * enemy leader are in the hexes towards its side, they pay for it, all at the same time;
 * otherwise (the edge of the map) the elephant loses the blocks, as any unit.
 * @param {Game} game
 * @param {Hex} elephantHex
 * @param {number} blocked
 * @param {function(): void} [beforeLeaderEvades] called if the elephant is eliminated, before its
 *   leader evades (e.g. to push the momentum advance phase, that comes after the evasion)
 * @returns {GameEvent[]}
 */
export function blockRetreat(game, elephantHex, blocked, beforeLeaderEvades = () => {}) {
    const elephant = game.unitAt(elephantHex);
    const back = elephant.side === game.scenario.sideNorth ? elephantHex.northernNeighbors : elephantHex.southernNeighbors;
    const blockers = game.subtractOffMap(back).filter(hex => {
        if (game.unitAt(hex)) return true;
        const leader = game.leaderAt(hex);
        return leader !== undefined && leader.side !== elephant.side;
    });
    if (blockers.length === 0) {
        const damage = Math.min(blocked, game.unitStrength(elephant));
        const events = [new RetreatLossEvent(elephant, elephantHex, damage)];
        const eliminated = damage >= game.unitStrength(elephant);
        if (!eliminated) {
            events.push(...checkLeaderOfDamagedUnit(game, elephantHex));
            game.damageUnit(elephant, damage);
            return events;
        }
        game.damageUnit(elephant, damage);
        events.push(new UnitKilledEvent(elephantHex, elephant));
        beforeLeaderEvades();
        return events.concat(handleLeaderOfEliminatedUnit(game, elephantHex));
    }
    // all the losses at once, then the eliminations: both sides may win, for a draw
    const events = [];
    const losses = [];
    for (const hex of blockers) {
        const unit = game.unitAt(hex);
        if (!unit) {
            const leader = game.killLeader(hex);
            events.push(new LeaderKilledEvent(hex, leader));
            continue;
        }
        const damage = Math.min(blocked, game.unitStrength(unit));
        events.push(new BlockedRetreatEvent(unit, hex, elephant, damage));
        losses.push({ unit, hex, damage });
    }
    const eliminated = losses.filter(({ unit, damage }) => damage >= game.unitStrength(unit));
    for (const { unit, hex, damage } of losses) {
        if (damage < game.unitStrength(unit)) {
            events.push(...checkLeaderOfDamagedUnit(game, hex));
        }
        game.damageUnit(unit, damage);
    }
    for (const { unit, hex } of eliminated) {
        events.push(new UnitKilledEvent(hex, unit));
        events.push(...handleLeaderOfEliminatedUnit(game, hex));
    }
    return events;
}
