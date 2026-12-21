import { makeCloseCombatCommand } from "./close_combat_command.js";
import { Command } from "./commands.js";

function assertDefined(hex) {
    if (hex === undefined) {
        throw new Error(`Hex is undefined`);
    }
    return hex;
}

export class FirstDefenderDoesNotEvadeCommand extends Command {
    constructor(defenderHex, attackerHex) {
        super();
        this.defenderHex = assertDefined(defenderHex);
        this.attackerHex = assertDefined(attackerHex);
    }

    play(game) {
        game.shiftPhase();
        // the First Strike choice, if any, was offered together with the evasion
        return makeCloseCombatCommand(this.defenderHex, this.attackerHex).resolve(game);
    }

    /** @returns {boolean} false: it rolls the dice, the close combat that follows */
    isDeterministic() {
        return false;
    }

    toString() {
        return `FirstDefenderDoesNotEvade in ${this.defenderHex} attacked from ${this.attackerHex}`;
    }
}
