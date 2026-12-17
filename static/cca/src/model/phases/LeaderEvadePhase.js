import { Hex } from "../../lib/hexlib.js";
import { makeLeaderCannotEvadeCommand, makeLeaderEvadeCommand } from "../commands/leader_evade_command.js";
import { Side } from "../side.js";
import { Phase } from "./Phase.js";

/**
 * The owner of a leader chooses where the leader evades.  Several leaders may have to evade
 * at once (an elephant's rampage): a hex that another leader, evading first, has taken is no
 * longer offered; if none is left, the destinations are found again, and if there is none,
 * the leader leaves the map or is eliminated.
 */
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
        const leader = game.leaderAt(this.fromHex);
        const isFree = hex => {
            const unit = game.unitAt(hex);
            return !game.leaderAt(hex) && (!unit || unit.side === leader.side);
        };
        let toHexes = this.toHexes.filter(isFree);
        if (toHexes.length === 0) {
            toHexes = leader.evadeDestinations(this.fromHex, game).hexes;
        }
        if (toHexes.length === 0) {
            return [makeLeaderCannotEvadeCommand(this.fromHex)];
        }
        return toHexes.map(toHex => makeLeaderEvadeCommand(toHex, this.fromHex));
    }
}
