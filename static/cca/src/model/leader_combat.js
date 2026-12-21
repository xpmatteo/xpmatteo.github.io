/*
    Leader casualty checks and leader evasion, shared by the combat commands.

    - When a unit with an attached leader loses blocks without being eliminated, the opponent
      rolls 2 dice: two leader symbols kill the leader.
    - When the unit is eliminated, 1 die: a leader symbol kills him, otherwise he evades.
    - A lone leader attacked is killed by one leader symbol, otherwise he evades.
    - Only one leader casualty check is made in a combat sequence.
*/
import { RESULT_LEADER } from "./dice.js";
import { LeaderCasualtyCheckEvent, LeaderKilledEvent, LeaderLeftMapEvent } from "./events.js";
import { LeaderEvadePhase } from "./phases/LeaderEvadePhase.js";

/**
 * @param {Game} game
 * @param {Hex} hex
 * @param {number} diceCount
 * @param {number} leaderSymbolsNeeded
 * @returns {GameEvent[]}
 */
function casualtyCheck(game, hex, diceCount, leaderSymbolsNeeded) {
    const leader = game.leaderAt(hex);
    const diceResults = game.roll(diceCount);
    const hit = diceResults.filter(r => r === RESULT_LEADER).length >= leaderSymbolsNeeded;
    const events = [new LeaderCasualtyCheckEvent(hex, leader, diceResults, hit)];
    if (hit) {
        game.killLeader(hex);
        events.push(new LeaderKilledEvent(hex, leader));
    }
    return events;
}

/**
 * The unit in hex lost blocks but survives: check its attached leader, if any
 * @param {Game} game
 * @param {Hex} hex
 * @returns {GameEvent[]}
 */
export function checkLeaderOfDamagedUnit(game, hex) {
    if (!game.leaderAt(hex)) return [];
    return casualtyCheck(game, hex, 2, 2);
}

/**
 * The unit that was in hex has been eliminated: its leader, if any, is checked with one die
 * (unless he was already checked in this combat sequence) and, if he survives, evades.
 * Call this after the momentum advance phase, if any, has been pushed: the evasion comes first.
 * @param {Game} game
 * @param {Hex} hex
 * @param {boolean} alreadyChecked
 * @returns {GameEvent[]}
 */
export function handleLeaderOfEliminatedUnit(game, hex, alreadyChecked = false) {
    if (!game.leaderAt(hex)) return [];
    if (!alreadyChecked) {
        const events = casualtyCheck(game, hex, 1, 1);
        if (!game.leaderAt(hex)) return events;
        return events.concat(startLeaderEvade(game, hex));
    }
    return startLeaderEvade(game, hex);
}

/**
 * A lone leader is attacked with these dice: one leader symbol kills him, otherwise he evades
 * @param {Game} game
 * @param {Hex} hex
 * @param {DiceResult[]} diceResults
 * @returns {GameEvent[]}
 */
export function resolveAttackOnLoneLeader(game, hex, diceResults) {
    const leader = game.leaderAt(hex);
    if (diceResults.includes(RESULT_LEADER)) {
        game.killLeader(hex);
        return [new LeaderKilledEvent(hex, leader)];
    }
    return startLeaderEvade(game, hex);
}

/**
 * The leader in hex must evade: push a phase where his owner chooses where.  If he cannot
 * evade on the map, he leaves it on his own side if he can, or else he is eliminated.
 * @param {Game} game
 * @param {Hex} hex
 * @returns {GameEvent[]}
 */
export function startLeaderEvade(game, hex) {
    const leader = game.leaderAt(hex);
    const { hexes, canLeaveMap } = leader.evadeDestinations(hex, game);
    if (hexes.length > 0) {
        game.unshiftPhase(new LeaderEvadePhase(leader.side, hex, hexes));
        return [];
    }
    if (canLeaveMap) {
        game.removeLeaderFromMap(hex);
        return [new LeaderLeftMapEvent(hex, leader)];
    }
    game.killLeader(hex);
    return [new LeaderKilledEvent(hex, leader)];
}

/**
 * Leaders that must evade do it before anything else happens: the phase comes after the evasions
 * that are waiting
 * @param {Game} game
 * @param {Phase} phase
 */
export function insertAfterLeadersEvade(game, phase) {
    const next = game.phases.findIndex(p => !(p instanceof LeaderEvadePhase));
    game.phases.splice(next === -1 ? game.phases.length : next, 0, phase);
}
