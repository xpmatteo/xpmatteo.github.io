import { Hex } from "../../lib/hexlib.js";
import { makeBonusCloseCombatCommand, makeSkipBonusCloseCombatCommand } from "../commands/BonusCloseCombatCommand.js";
import { makeCloseCombatOrEvasionCommand } from "./BattlePhase.js";
import { makeAttackLeaderCommand } from "../commands/attack_leader_command.js";
import { Phase } from "./Phase.js";

/*
    After a momentum advance, a unit that is eligible may battle any adjacent enemy unit
    once more, or skip the bonus close combat.
 */
export class BonusCloseCombatPhase extends Phase {
    /**
     * @param {Hex} fromHex the hex of the unit that just made a momentum advance
     */
    constructor(fromHex) {
        super("bonus close combat");
        this.fromHex = fromHex;
    }

    validCommands(game) {
        game = game.toGame();
        const unit = game.unitAt(this.fromHex);
        const commands = unit.validCloseCombatTargets(this.fromHex, game).map(defendingHex =>
            makeBonusCloseCombatCommand(makeCloseCombatOrEvasionCommand(game, unit, this.fromHex, defendingHex)));
        // a lone enemy leader may be attacked as well
        unit.validCloseCombatLeaderTargets(this.fromHex, game).forEach(leaderHex =>
            commands.push(makeBonusCloseCombatCommand(makeAttackLeaderCommand(leaderHex, this.fromHex))));
        commands.push(makeSkipBonusCloseCombatCommand(this.fromHex));
        return commands;
    }
}
