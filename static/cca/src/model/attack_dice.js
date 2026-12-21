import { closeCombatDiceCount, Strike } from "./commands/abstract_close_combat_command.js";
import { rangedCombatDiceCount } from "./commands/ranged_combat_command.js";
import { BonusCloseCombatPhase } from "./phases/BonusCloseCombatPhase.js";

/**
 * The number of dice a unit would roll if it attacked an enemy unit or lone leader now, in close
 * combat if adjacent, else in ranged combat.  Changes nothing in the game.
 * @param {Game} game in a phase where the unit may attack
 * @param {Hex} fromHex the attacking unit's hex
 * @param {Hex} toHex the target's hex
 * @returns {number}
 */
export function expectedDiceCount(game, fromHex, toHex) {
    // The count depends on what is recorded when the attack is declared, so declare it on a copy
    const declared = game.clone();
    const attacker = declared.unitAt(fromHex);
    if (declared.currentPhase instanceof BonusCloseCombatPhase) {
        declared.markBonusCloseCombat(attacker);
    }
    declared.beginCombat(fromHex, toHex);
    if (toHex.distance(fromHex) > 1) {
        return rangedCombatDiceCount(attacker, fromHex, declared);
    }
    const target = declared.unitAt(toHex) || declared.leaderAt(toHex);
    return closeCombatDiceCount(attacker, declared, Strike.ORDERED, target);
}
