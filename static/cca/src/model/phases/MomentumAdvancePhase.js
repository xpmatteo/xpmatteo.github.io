import { Hex } from "../../lib/hexlib.js";
import { makeMomentumAdvanceCommand } from "../commands/MomentumAdvanceCommand.js";
import { makeSkipMomentumAdvanceCommand } from "../commands/SkipMomentumAdvanceCommand.js";
import { Phase } from "./Phase.js";

export class MomentumAdvancePhase extends Phase {
    /**
     * @param {Hex} toHex
     * @param {Hex} fromHex
     */
    constructor(toHex, fromHex) {
        super("Advance After Combat");
        this.toHex = toHex;
        this.fromHex = fromHex;
    }

    toString() {
        return `advance after combat (click the empty hex to advance, or the attacking unit to stay)`;
    }

    validCommands(game) {
        // out of a ford advances only a unit that was there at the start of the turn
        if (game.unitAt(this.toHex) || game.leaderAt(this.toHex) || game.wasStoppedByTerrain(this.fromHex)) {
            return [makeSkipMomentumAdvanceCommand(this.fromHex)];
        }
        return [makeMomentumAdvanceCommand(this.toHex, this.fromHex), makeSkipMomentumAdvanceCommand(this.fromHex)];
    }
}

