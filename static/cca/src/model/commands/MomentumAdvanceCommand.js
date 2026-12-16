import { Hex } from "../../lib/hexlib.js";
import { isEligibleForBonusCloseCombat } from "../bonus_close_combat.js";
import { BonusCloseCombatPhase } from "../phases/BonusCloseCombatPhase.js";
import { Command } from "./commands.js";

class MomentumAdvanceCommand extends Command {
    constructor(toHex, fromHex) {
        super();
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    play(game) {
        const unit = game.unitAt(this.fromHex);
        game.moveUnit(this.toHex, this.fromHex);
        game.addMovementTrail(this.toHex, this.fromHex);
        game.shiftPhase();
        if (!game.hasMadeBonusCloseCombat(unit) && isEligibleForBonusCloseCombat(unit, game)
            && (unit.validCloseCombatTargets(this.toHex, game).length > 0
                || unit.validCloseCombatLeaderTargets(this.toHex, game).length > 0)) {
            game.unshiftPhase(new BonusCloseCombatPhase(this.toHex));
        }
        return [];
    }

    toString() {
        return `Momentum advance ${this.fromHex} to ${this.toHex}`;
    }
}

/** @type {Map<Hex, Map<Hex, MomentumAdvanceCommand>>} */
const MOMENTUM_ADVANCE_COMMANDS = new Map();

export function makeMomentumAdvanceCommand(toHex, fromHex) {
    if (!MOMENTUM_ADVANCE_COMMANDS.has(toHex)) {
        MOMENTUM_ADVANCE_COMMANDS.set(toHex, new Map());
    }
    if (!MOMENTUM_ADVANCE_COMMANDS.get(toHex).has(fromHex)) {
        MOMENTUM_ADVANCE_COMMANDS.get(toHex).set(fromHex, new MomentumAdvanceCommand(toHex, fromHex));
    }
    return MOMENTUM_ADVANCE_COMMANDS.get(toHex).get(fromHex);
}
