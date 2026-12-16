import { Hex } from "../../lib/hexlib.js";
import { makeLeaderEvadeCommand } from "../commands/leader_evade_command.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";

/** The owner of a leader chooses where the leader evades */
export class LeaderEvadePhase extends Phase {
    /**
     * @param {Side} leaderSide
     * @param {Hex} fromHex
     * @param {Hex[]} toHexes
     */
    constructor(leaderSide, fromHex, toHexes) {
        super("leader evade");
        this.temporarySide = leaderSide;
        this.fromHex = fromHex;
        this.toHexes = toHexes;
    }

    validCommands(game) {
        return this.toHexes.map(toHex => makeLeaderEvadeCommand(toHex, this.fromHex));
    }
}
