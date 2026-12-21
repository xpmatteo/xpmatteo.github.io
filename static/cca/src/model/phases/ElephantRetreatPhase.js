import { Hex } from "../../lib/hexlib.js";
import {
    makeElephantBattlesCommand, makeElephantHoldsCommand, makeElephantRetreatCommand, WhenElephantHolds,
} from "../commands/elephant_retreat_command.js";
import { elephantRetreatDestinations } from "../elephant_combat.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";

export { WhenElephantHolds };

/*
    An elephant that must retreat has rampaged: its owner chooses where it retreats.  The hexes
    are found when the phase comes up, after the leaders hit by the rampage have evaded, since
    they may have freed or blocked the way.  If the elephant cannot move at all, the only
    command is to stay: the units in the way lose blocks, and the combat goes on as if the
    elephant had held its ground (it battles back, or it attacks after a First Strike).
 */
export class ElephantRetreatPhase extends Phase {
    /**
     * @param {Hex} elephantHex
     * @param {Side} side the elephant's side
     * @param {number} distance the hexes it must retreat
     * @param {Object} [options]
     * @param {Hex|null} [options.opponentHex] the unit the elephant is in close combat with
     * @param {boolean} [options.momentumAdvance] true if the opponent may advance after the retreat
     * @param {string} [options.whenHolds] one of the WhenElephantHolds values
     */
    constructor(elephantHex, side, distance,
                { opponentHex = null, momentumAdvance = false, whenHolds = WhenElephantHolds.NOTHING } = {}) {
        super("elephant retreat");
        this.temporarySide = side;
        this.fromHex = elephantHex;
        this.distance = distance;
        this.opponentHex = opponentHex;
        this.momentumAdvance = momentumAdvance;
        this.whenHolds = whenHolds;
    }

    toString() {
        return `elephant retreat ${this.distance} hex${this.distance > 1 ? "es" : ""} ` +
            `(click the hex to retreat to)`;
    }

    validCommands(game) {
        const destinations = elephantRetreatDestinations(game, this.fromHex, this.distance, this.temporarySide);
        if (destinations.length === 0) {
            return [makeElephantHoldsCommand(this.fromHex, this.distance, this.opponentHex,
                this.momentumAdvance, this.whenHolds)];
        }
        const advanceFrom = this.momentumAdvance ? this.opponentHex : null;
        return destinations.map(({ hex, blocked }) =>
            makeElephantRetreatCommand(hex, this.fromHex, blocked, advanceFrom));
    }
}

/**
 * The elephant could not retreat, and the leaders of the units it crushed have evaded: now it
 * battles back, or attacks after a First Strike.  Without leaders to evade it does so at once,
 * without this phase.
 */
export class ElephantBattlesPhase extends Phase {
    /**
     * @param {Hex} elephantHex
     * @param {Side} side the elephant's side
     * @param {Hex} opponentHex
     * @param {string} whenHolds BATTLE_BACK or ATTACK, one of the WhenElephantHolds values
     */
    constructor(elephantHex, side, opponentHex, whenHolds) {
        super("elephant battles (click the elephant)");
        this.temporarySide = side;
        this.fromHex = elephantHex;
        this.opponentHex = opponentHex;
        this.whenHolds = whenHolds;
    }

    validCommands(game) {
        return [makeElephantBattlesCommand(this.fromHex, this.opponentHex, this.whenHolds)];
    }
}
