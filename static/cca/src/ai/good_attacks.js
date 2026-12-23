import { closeCombatDiceCount, Strike } from "../model/commands/abstract_close_combat_command.js";
import { endPhaseCommand } from "../model/commands/EndPhaseCommand.js";
import { BattlePhase } from "../model/phases/BattlePhase.js";

/**
 * Does not offer the end of the battle phase while a unit has a good attack: the search must choose which.
 * The learned evaluation gives points to a unit next to an enemy, and an enemy that evades takes them away: so
 * the AI moved next to light infantry and then did not attack it.
 * @param {Game} game
 * @param {Command[]} commands
 * @returns {Command[]}
 */
export function withoutGivingUpAttacks(game, commands) {
    if (commands.length < 2 || !(game.currentPhase instanceof BattlePhase)) return commands;
    if (!commands.some(command => isGoodAttack(game, command))) return commands;
    return commands.filter(command => command !== endPhaseCommand());
}

/**
 * An attack without battle back is always good: ranged combat, or on a lone leader.  A close combat is good if the
 * attacker expects to take from the defender at least the share of its blocks that the battle back would take from
 * the attacker.  A unit with one block does not have to attack in close combat.
 * @param {Game} game
 * @param {Command} command
 * @returns {boolean}
 */
function isGoodAttack(game, { fromHex, toHex }) {
    if (toHex === undefined) return false;
    const defender = game.unitAt(toHex);
    if (defender === undefined || fromHex.distance(toHex) > 1) return true;
    const attacker = game.unitAt(fromHex);
    const attackerBlocks = game.unitStrength(attacker);
    if (attackerBlocks === 1) return false;
    return expectedHits(game, attacker, defender, Strike.ORDERED) / game.unitStrength(defender) >=
        expectedHits(game, defender, attacker, Strike.BATTLE_BACK) / attackerBlocks;
}

/** Without the special rules on single dice: the re-rolls of elephants, the hits that some units ignore */
function expectedHits(game, striker, target, strike) {
    const hasLeader = striker.benefitsFromLeaders && game.leaderAt(game.hexOfUnit(striker)) !== undefined;
    const faces = 1 + (striker.hitsWithSwords && target.takesSwordHits(striker) ? 1 : 0) +
        (hasLeader || striker.hitsWithLeaderSymbols ? 1 : 0);
    return closeCombatDiceCount(striker, game, strike, target) * faces / 6;
}
