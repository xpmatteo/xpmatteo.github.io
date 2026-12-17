import { Hex } from "../../lib/hexlib.js";
import { BattleBackEvent } from "../events.js";
import { AttackerRetreatPhase } from "../phases/attacker_retreat_phase.js";
import { ElephantRetreatPhase } from "../phases/ElephantRetreatPhase.js";
import { AbstractCloseCombatCommand, closeCombatDiceCount, Strike } from "./abstract_close_combat_command.js";

class IgnoreFlagAndBattleBackCommand extends AbstractCloseCombatCommand {
    /**
     * @param {Hex} battleBackHex
     * @param {Hex} originalAttackerHex
     */
    constructor(battleBackHex, originalAttackerHex) {
        super();
        this.battleBackHex = battleBackHex;
        this.originalAttackerHex = originalAttackerHex;
    }

    toString() {
        return `Ignore Flag and Battle Back from ${this.battleBackHex} to ${this.originalAttackerHex}`;
    }

    play(game) {
        const battleBackUnit = game.unitAt(this.battleBackHex);
        const attackingUnit = game.unitAt(this.originalAttackerHex);
        const events = [new BattleBackEvent(this.originalAttackerHex, this.battleBackHex,
            closeCombatDiceCount(battleBackUnit, game, Strike.BATTLE_BACK, attackingUnit))];
        // leave the retreat phase first, so that the phases the battle back pushes come next
        game.shiftPhase();
        const battleBack = this.strike(game, this.battleBackHex, this.originalAttackerHex, Strike.BATTLE_BACK, {
            retreat: retreatHexes => new AttackerRetreatPhase(this.originalAttackerHex, retreatHexes),
            elephantRetreat: distance => new ElephantRetreatPhase(this.originalAttackerHex, attackingUnit.side, distance),
        });
        return events.concat(battleBack.events);
    }
}

/** @type {Map<Hex, Map<Hex, IgnoreFlagAndBattleBackCommand>>} */
const IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS = new Map();

export function makeIgnoreFlagAndBattleBackCommand(battleBackHex, originalAttackerHex) {
    if (!IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS.has(battleBackHex)) {
        IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS.set(battleBackHex, new Map());
    }
    if (!IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS.get(battleBackHex).has(originalAttackerHex)) {
        IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS.get(battleBackHex).set(originalAttackerHex, new IgnoreFlagAndBattleBackCommand(battleBackHex, originalAttackerHex));
    }
    return IGNORE_FLAG_AND_BATTLE_BACK_COMMANDS.get(battleBackHex).get(originalAttackerHex);
}
