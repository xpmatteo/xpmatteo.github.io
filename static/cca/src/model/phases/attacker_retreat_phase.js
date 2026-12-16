import { Hex } from "../../lib/hexlib.js";
import { makeRetreatCommand } from "../commands/retreatCommand.js";
import { Phase } from "./Phase.js";


export class AttackerRetreatPhase extends Phase {
    /**
     * @param {Hex} defendingHex
     * @param {Hex[]} retreatHexes
     */
    constructor(defendingHex, retreatHexes) {
        super("attacker retreat");
        this.fromHex = defendingHex;
        this.retreatHexes = retreatHexes;
    }

    validCommands(game) {
        return this.retreatHexes.map(toHex => {
            return makeRetreatCommand(toHex, this.fromHex);
        });
    }
}
