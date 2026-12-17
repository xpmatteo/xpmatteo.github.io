import { CloseCombatWithEvasionCommand } from "../commands/CloseCombatWithEvasionCommand.js";
import { Phase } from "./Phase.js";
import {endPhaseCommand} from "../commands/EndPhaseCommand.js";
import {makeCloseCombatCommand} from "../commands/close_combat_command.js";
import { makeRangedCombatCommand } from "../commands/ranged_combat_command.js";
import { makeAttackLeaderCommand } from "../commands/attack_leader_command.js";

/**
 * @param {Unit} unit an ordered unit
 * @param {Game} game
 * @returns {boolean} false if the card being played forbids ranged combat to the unit
 */
export function allowsRangedCombat(unit, game) {
    return !game.currentCard || game.currentCard.allowsRangedCombat(unit, game);
}

/**
 * The command for a close combat: the defender gets a chance to evade, if it can
 * @param {Game} game
 * @param {Unit} attackingUnit
 * @param {Hex} attackingHex
 * @param {Hex} defendingHex
 * @returns {Command}
 */
export function makeCloseCombatOrEvasionCommand(game, attackingUnit, attackingHex, defendingHex) {
    const defendingUnit = game.unitAt(defendingHex);
    if (defendingUnit.canEvade(attackingUnit) && game.evasionPaths(defendingHex).length > 0) {
        return new CloseCombatWithEvasionCommand(defendingUnit.side, defendingHex, attackingHex);
    }
    return makeCloseCombatCommand(defendingHex, attackingHex);
}

export class BattlePhase extends Phase {
    constructor() {
        super("battle");
    }

    validCommands(game) {
        let commands = [];
        game.foreachUnit((attackingUnit, attackingHex) => {
            if (!game.isOrdered(attackingUnit)) {
                return;
            }
            if (game.spentUnits.includes(attackingUnit)) {
                return;
            }
            attackingUnit.validCloseCombatTargets(attackingHex, game).forEach(defendingHex => {
                commands.push(makeCloseCombatOrEvasionCommand(game, attackingUnit, attackingHex, defendingHex));
            });
            if (game.board.hasLeaders) {
                attackingUnit.validCloseCombatLeaderTargets(attackingHex, game).forEach(to => {
                    commands.push(makeAttackLeaderCommand(to, attackingHex));
                });
            }
            if (!allowsRangedCombat(attackingUnit, game)) {
                return;
            }
            attackingUnit.validRangedCombatTargets(attackingHex, game).forEach(to => {
                commands.push(makeRangedCombatCommand(to, attackingHex));
            });
            if (game.board.hasLeaders) {
                attackingUnit.validRangedCombatLeaderTargets(attackingHex, game).forEach(to => {
                    commands.push(makeAttackLeaderCommand(to, attackingHex));
                });
            }
        });
        // the phase ends only when no ordered unit can battle: this also makes the close
        // combat of a warrior's charge compulsory, if a target remains
        if (commands.length === 0) {
            commands.push(endPhaseCommand());
        }
        return commands;
    }
}
