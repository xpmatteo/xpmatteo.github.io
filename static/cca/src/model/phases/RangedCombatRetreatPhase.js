import { Hex } from "../../lib/hexlib.js";
import { makeRetreatCommand } from "../commands/retreatCommand.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";


/** The defender chooses where his unit retreats after a ranged combat */
export class RangedCombatRetreatPhase extends Phase {
    /**
     * @param {Hex} defendingHex
     * @param {Hex[]} retreatHexes
     * @param {Side} retreatingSide
     */
    constructor(defendingHex, retreatHexes, retreatingSide) {
        super("retreat");
        this.temporarySide = retreatingSide;
        this.fromHex = defendingHex;
        this.retreatHexes = retreatHexes;
    }

    validCommands(game) {
        return this.retreatHexes.map(toHex => {
            return makeRetreatCommand(toHex, this.fromHex);
        });
    }
}
